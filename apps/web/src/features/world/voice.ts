import {
  isMeetingSeat,
  type VoiceConfigResponse,
  type VoiceTokenResponse,
  voiceGain,
} from '@playground/shared';
import {
  type LocalTrackPublication,
  type Participant,
  type RemoteTrack,
  type RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
} from 'livekit-client';
import { create } from 'zustand';
import { api } from '../../stores/session';
import { player } from './input';
import { remotes, setVoiceState, usePresence } from './presence';

/**
 * Voice chat over LiveKit. Each area of a playground room (courtyard, tea clearing, lake
 * shore) is one LiveKit room, so you only hear people where you are. Within it each client
 * subscribes to the people in reach (see `voiceGain`) and sets their volume by distance, a
 * few times a second.
 */

export type VoiceUiState = 'off' | 'connecting' | 'muted' | 'on';

interface VoiceStore {
  /** Is voice set up on the server? null until asked. */
  enabled: boolean | null;
  state: VoiceUiState;
  /** Ids of the people talking right now (including you). */
  speaking: Record<string, true>;
  error: 'micDenied' | 'failed' | 'shareFailed' | null;
  /** The screen shared in the meeting room (someone else's, or ours), if any. */
  screen: { id: string; sid: string; video: HTMLVideoElement } | null;
  /** We are sharing our screen. */
  sharing: boolean;
}

export const useVoice = create<VoiceStore>(() => ({
  enabled: null,
  state: 'off',
  speaking: {},
  error: null,
  screen: null,
  sharing: false,
}));

/** How often the mix follows people walking around. */
const MIX_MS = 250;
/** Silent this long before the stream is dropped (walking past the edge and back). */
const DROP_AFTER_MS = 3000;

let room: Room | null = null;
let roomFor: string | null = null;
let mixTimer: ReturnType<typeof setInterval> | undefined;
const silentSince = new Map<string, number>();
/** One <audio> per subscribed track, by track sid. */
const players = new Map<string, HTMLMediaElement>();
const dropAudio = (sid: string) => {
  players.get(sid)?.remove();
  players.delete(sid);
};
const audioBox = () => {
  let box = document.getElementById('voice-audio');
  if (!box) {
    box = document.createElement('div');
    box.id = 'voice-audio';
    box.hidden = true;
    document.body.append(box);
  }
  return box;
};

/** Asks the server once whether voice is available. */
export async function loadVoiceConfig() {
  if (useVoice.getState().enabled !== null) return;
  try {
    const res = await api.request<VoiceConfigResponse>('/voice');
    useVoice.setState({ enabled: res.enabled });
  } catch {
    useVoice.setState({ enabled: false });
  }
}

/**
 * Joins the voice channel of the area we are in, in `roomId`, with the microphone on (call
 * from a click). `mic: false` joins listening only.
 */
export async function joinVoice(roomId: string, mic = true) {
  if (room) return;
  useVoice.setState({ state: 'connecting', error: null });
  const lk = new Room({
    dynacast: true,
    audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  room = lk;
  roomFor = roomId;
  lk.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
    useVoice.setState({
      speaking: Object.fromEntries(speakers.map((s) => [s.identity, true as const])),
    });
  });
  lk.on(
    RoomEvent.TrackSubscribed,
    (track: RemoteTrack, pub: RemoteTrackPublication, p: Participant) => {
      if (pub.source === Track.Source.ScreenShare) {
        showScreen(p.identity, pub.trackSid, track.attach());
      }
    },
  );
  lk.on(RoomEvent.TrackUnsubscribed, (_track: RemoteTrack, pub: RemoteTrackPublication) => {
    if (pub.source === Track.Source.ScreenShare) hideScreen(pub.trackSid);
  });
  lk.on(RoomEvent.LocalTrackPublished, (pub: LocalTrackPublication) => {
    if (pub.source !== Track.Source.ScreenShare || !pub.track) return;
    showScreen(lk.localParticipant.identity, pub.trackSid, pub.track.attach());
    useVoice.setState({ sharing: true });
  });
  lk.on(RoomEvent.LocalTrackUnpublished, (pub: LocalTrackPublication) => {
    if (pub.source !== Track.Source.ScreenShare) return;
    hideScreen(pub.trackSid);
    useVoice.setState({ sharing: false });
  });
  lk.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, pub: RemoteTrackPublication) => {
    if (track.kind !== Track.Kind.Audio) return;
    dropAudio(pub.trackSid);
    const el = track.attach();
    players.set(pub.trackSid, el);
    audioBox().append(el);
  });
  lk.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, pub: RemoteTrackPublication) => {
    track.detach();
    dropAudio(pub.trackSid);
  });
  lk.on(RoomEvent.Disconnected, () => {
    if (room !== lk) return;
    cleanUp();
    useVoice.setState({ error: 'failed' });
  });
  try {
    const { url, token } = await api.request<VoiceTokenResponse>(
      `/rooms/${encodeURIComponent(roomId)}/voice-token`,
      'POST',
    );
    if (room !== lk) return;
    await lk.connect(url, token, { autoSubscribe: false });
    if (room !== lk) {
      await lk.disconnect();
      return;
    }
  } catch {
    if (room === lk) {
      cleanUp();
      useVoice.setState({ error: 'failed' });
    }
    return;
  }
  // Browsers only play audio after a gesture; the click that got us here counts.
  void lk.startAudio().catch(() => undefined);
  mixTimer = setInterval(mix, MIX_MS);
  mix();
  if (!mic) {
    setState('muted');
    return;
  }
  try {
    await lk.localParticipant.setMicrophoneEnabled(true);
    setState('on');
  } catch {
    // No microphone, or permission refused: listen only.
    setState('muted');
    useVoice.setState({ error: 'micDenied' });
  }
}

/** Microphone on / off (while in voice). */
export async function toggleMic() {
  const lk = room;
  if (!lk || useVoice.getState().state === 'connecting') return;
  const on = !lk.localParticipant.isMicrophoneEnabled;
  try {
    await lk.localParticipant.setMicrophoneEnabled(on);
    setState(on ? 'on' : 'muted');
    useVoice.setState({ error: null });
  } catch {
    setState('muted');
    useVoice.setState({ error: 'micDenied' });
  }
}

export async function leaveVoice() {
  const lk = room;
  cleanUp();
  await lk?.disconnect().catch(() => undefined);
}

/** The voice channel belongs to one room: leave it when changing rooms. */
export function leaveVoiceIfNot(roomId: string) {
  if (roomFor && roomFor !== roomId) void leaveVoice();
}

/** V: join, or toggle the microphone. */
export function voiceHotkey(roomId: string) {
  const { enabled, state } = useVoice.getState();
  if (!enabled) return;
  if (state === 'off') void joinVoice(roomId);
  else void toggleMic();
}

function setState(state: 'muted' | 'on') {
  useVoice.setState({ state });
  setVoiceState(state);
}

/** Forgets the connection; `quiet` keeps showing us in voice (we are about to rejoin). */
function cleanUp(quiet = false) {
  clearInterval(mixTimer);
  mixTimer = undefined;
  room = null;
  roomFor = null;
  silentSince.clear();
  players.clear();
  document.getElementById('voice-audio')?.replaceChildren();
  useVoice.setState(
    quiet
      ? { speaking: {}, screen: null, sharing: false }
      : { state: 'off', speaking: {}, screen: null, sharing: false },
  );
  if (!quiet) setVoiceState('off');
}

/**
 * Each area has its own voice channel: through a gate, hang up and call the next area's,
 * keeping the microphone as it was.
 */
usePresence.subscribe((s, prev) => {
  if (s.area === prev.area || !room || !roomFor) return;
  const lk = room;
  const roomId = roomFor;
  const mic = useVoice.getState().state !== 'muted';
  lk.removeAllListeners();
  cleanUp(true);
  void lk.disconnect().catch(() => undefined);
  void joinVoice(roomId, mic);
});

function showScreen(id: string, sid: string, el: HTMLMediaElement) {
  const video = el as HTMLVideoElement;
  video.muted = true;
  video.playsInline = true;
  void video.play().catch(() => undefined);
  useVoice.setState({ screen: { id, sid, video } });
}

function hideScreen(sid: string) {
  if (useVoice.getState().screen?.sid === sid) useVoice.setState({ screen: null });
}

/** Share our screen in the meeting room (from a click: the browser asks which screen). */
export async function shareScreen() {
  const lk = room;
  if (!lk) return;
  try {
    await lk.localParticipant.setScreenShareEnabled(true, { audio: false });
    useVoice.setState({ error: null });
  } catch {
    useVoice.setState({ error: 'shareFailed', sharing: false });
  }
}

export async function stopSharing() {
  await room?.localParticipant.setScreenShareEnabled(false).catch(() => undefined);
  useVoice.setState({ sharing: false });
}

/** Both sitting at the meeting table: heard in full, whatever the distance. */
const atMeeting = (id: string) =>
  isMeetingSeat(player.seat) && isMeetingSeat(remotes.get(id)?.seat);

/** Subscribe to who we can hear, at the right volume; drop who we can't. */
function mix() {
  const lk = room;
  if (!lk) return;
  const now = Date.now();
  for (const p of lk.remoteParticipants.values()) {
    const where = remotes.get(p.identity);
    const gain = atMeeting(p.identity) ? 1 : where ? voiceGain(player, where) : 0;
    // A shared screen is watched by everyone in the area.
    for (const pub of p.videoTrackPublications.values()) {
      if (pub.source === Track.Source.ScreenShare && !pub.isSubscribed) pub.setSubscribed(true);
    }
    if (gain > 0) silentSince.delete(p.identity);
    else if (!silentSince.has(p.identity)) silentSince.set(p.identity, now);
    const drop = gain === 0 && now - (silentSince.get(p.identity) ?? now) >= DROP_AFTER_MS;
    for (const pub of p.audioTrackPublications.values()) {
      if (gain > 0 && !pub.isSubscribed) pub.setSubscribed(true);
      else if (drop && pub.isSubscribed) {
        pub.setSubscribed(false);
        dropAudio(pub.trackSid);
      }
    }
    p.setVolume(gain);
  }
}

if (import.meta.env.DEV) {
  // Lets browser automation see who is heard, and how loud.
  const w = window as unknown as { __playground?: Record<string, unknown> };
  w.__playground = {
    ...w.__playground,
    voiceMix: () =>
      [...(room?.remoteParticipants.values() ?? [])].map((p) => {
        const where = remotes.get(p.identity);
        return {
          id: p.identity,
          me: { x: player.x, z: player.z },
          them: where ? { x: where.x, z: where.z } : null,
          gain: where ? voiceGain(player, where) : 0,
          subscribed: [...p.audioTrackPublications.values()].map((t) => t.isSubscribed),
          tracks: p.audioTrackPublications.size,
        };
      }),
  };
}
