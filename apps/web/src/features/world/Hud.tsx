import {
  type Character,
  GATE_INFO,
  MAIN_ROOM,
  moonIllumination,
  moonPhaseName,
  roomLabel,
  sunTimes,
  type UserView,
} from '@playground/shared';
import { type ReactNode, useEffect, useState } from 'react';
import { LanguageSwitch } from '../../components/LanguageSwitch';
import { Button, Glass } from '../../components/ui';
import { useLocale, useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { APP_NAME } from '../../lib/config';
import { api } from '../../stores/session';
import { RoomSettings } from '../rooms/RoomSettings';
import {
  RoomsPanel,
  SharePanel,
  toggleRoomSettings,
  toggleRoomsUi,
  useRoomsUi,
} from '../rooms/RoomsPanel';
import { loadRoomInfo, useRoomInfo } from '../rooms/roomInfo';
import { navigate } from '../rooms/route';
import { ActionPrompt, Toast } from './ActionPrompt';
import { AskPanel } from './AskPanel';
import { ChatPanel, useChatHotkey } from './ChatPanel';
import { DeskPanel } from './DeskPanel';
import { useDesksSync } from './desks';
import { CatchCard, FishingPanel } from './FishingPanel';
import { toggleFishing, useFishingUi } from './fishingUi';
import { useFocusSync } from './focusTable';
import { GamePanel } from './GamePanel';
import { useWorldUi } from './input';
import { Joystick } from './Joystick';
import { Minimap } from './Minimap';
import { BigScreen, ScreenBanner, useMeetingSync } from './meeting';
import { PeoplePanel } from './PeoplePanel';
import { reclaimPresence, setChatOpen, usePresence } from './presence';
import { ReactionPicker, toggleReactions, useReactionHotkeys, useReactionUi } from './Reactions';
import { STATUS_EMOJI, StatusChip, StatusPanel } from './StatusPanel';
import { timeIsOverridden, WORLD_LOCATION, worldNow } from './sky/worldTime';
import { bindSound, toggleMute, useSound } from './sound';
import { TetBanner, TetCard, useTetLine } from './TetUi';
import { Tour } from './Tour';
import { FortuneCard, UtilityPanel, useNotesSync, useUtilHotkeys } from './UtilityPanels';
import { toggleMap, toggleUtil, typing, useUtilUi } from './utilUi';
import {
  joinVoice,
  leaveVoice,
  leaveVoiceIfNot,
  loadVoiceConfig,
  toggleMic,
  useVoice,
  voiceHotkey,
} from './voice';

const coarsePointer = () =>
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** Everything drawn over the 3D view. The layer ignores the pointer except on its panels. */
export function Hud({
  room,
  user,
  character,
  onEditCharacter,
}: {
  room: string;
  user: UserView;
  character: Character;
  onEditCharacter: () => void;
}) {
  const t = useT();
  const nearGate = useWorldUi((s) => s.nearGate);
  const [touch, setTouch] = useState(coarsePointer);
  const chatOpen = usePresence((s) => s.chatOpen);
  const unread = usePresence((s) => s.unread);
  const peopleCount = usePresence((s) => Object.keys(s.players).length + 1);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const myStatus = user.status.kind;
  const roomsUi = useRoomsUi((s) => s.open);
  const fishingOpen = useFishingUi((s) => s.open);
  const mapOpen = useUtilUi((s) => s.map);
  const helpOpen = useUtilUi((s) => s.panel === 'help');
  const reactionsOpen = useReactionUi((s) => s.open);
  const muted = useSound((s) => s.muted);
  useChatHotkey();
  useUtilHotkeys();
  useReactionHotkeys();
  useNotesSync(room);
  useDesksSync(room);
  useFocusSync();
  useMeetingSync();
  useEffect(() => bindSound(), []);
  useVoiceHotkey(room);
  // Where you are: the area, and which room (other than the main one).
  const place = t(`area.${usePresence((s) => s.area)}` as MessageKey);
  // The room's name when its owner gave it one.
  const info = useRoomInfo((s) => (s.room?.id === room ? s.room : null));
  const roomName = info ? roomLabel(info) : room;
  const settingsFor = useRoomsUi((s) => s.target);
  useEffect(() => {
    void loadRoomInfo(room);
  }, [room]);
  const area = room === MAIN_ROOM ? place : `${t('rooms.named', { id: roomName })} · ${place}`;

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const onChange = () => setTouch(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <div className="safe-pad pointer-events-none absolute inset-0 flex flex-col justify-between">
      <div className="flex flex-col-reverse items-start gap-3 sm:flex-row sm:justify-between">
        <Greeting name={user.displayName ?? ''} area={area} />
        <div className="flex flex-col items-end gap-2 self-end sm:self-auto">
          <Glass className="pointer-events-auto flex items-center gap-2 rounded-full p-1.5">
            <button
              type="button"
              aria-pressed={roomsUi === 'rooms'}
              onClick={() => toggleRoomsUi('rooms')}
              className={`flex h-9 max-w-64 items-center gap-2 rounded-full px-3 font-semibold text-sm transition ${
                roomsUi === 'rooms' ? 'bg-ink text-cream' : 'hover:bg-ink/5'
              }`}
            >
              <RoomsIcon />
              <span className="whitespace-nowrap">{t('rooms.switch')}</span>
              <span className="hidden truncate font-normal opacity-70 sm:inline">
                {room === MAIN_ROOM ? t('rooms.main') : roomName}
              </span>
            </button>
            {info?.owner && (
              <button
                type="button"
                aria-pressed={roomsUi === 'settings'}
                aria-label={t('roomAdmin.manage')}
                title={t('roomAdmin.manage')}
                onClick={() => toggleRoomSettings(info)}
                className={`flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 font-semibold text-sm transition ${
                  roomsUi === 'settings' ? 'bg-ink text-cream' : 'hover:bg-ink/5'
                }`}
              >
                <span aria-hidden>⚙</span>
                <span className="hidden sm:inline">{t('roomAdmin.manage')}</span>
              </button>
            )}
            {room !== MAIN_ROOM && (
              <button
                type="button"
                aria-pressed={roomsUi === 'share'}
                onClick={() => toggleRoomsUi('share')}
                className={`flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 font-semibold text-sm transition ${
                  roomsUi === 'share' ? 'bg-ink text-cream' : 'hover:bg-ink/5'
                }`}
              >
                <ShareIcon />
                <span className="hidden sm:inline">{t('rooms.share')}</span>
              </button>
            )}
            <span className="mx-1 h-6 w-px bg-ink/10" />
            <LanguageSwitch />
            <span className="mx-1 h-6 w-px bg-ink/10" />
            <span
              className="hidden max-w-40 truncate px-2 font-medium text-sm lg:block"
              title={user.email}
            >
              {user.displayName}
            </span>
            <button
              type="button"
              className="h-9 shrink-0 whitespace-nowrap rounded-full px-4 font-semibold text-muted-dark text-sm transition hover:bg-ink/5 hover:text-ink"
              onClick={() => void api.signOut()}
            >
              {t('home.signOut')}
            </button>
          </Glass>
          {roomsUi === 'rooms' && <RoomsPanel />}
          {roomsUi === 'share' && room !== MAIN_ROOM && <SharePanel room={room} />}
          {roomsUi === 'settings' && settingsFor && (
            <RoomSettings
              key={settingsFor.id}
              room={settingsFor}
              onClose={() => useRoomsUi.setState({ open: null, target: null })}
            />
          )}
          {!roomsUi && <Minimap />}
        </div>
      </div>

      <div className="flex flex-col items-center gap-3">
        <Tour />
        <ConnectionNotice />
        <VoiceNotice />
        {!statusOpen && <StatusChip />}
        <CatchCard />
        <FortuneCard />
        <TetCard />
        <TetBanner />
        <Toast />
        <AskPanel />
        <ScreenBanner />
        <ActionPrompt room={room} />
        {nearGate && nearGate !== 'main' && !GATE_INFO[nearGate].open && (
          <Glass className="animate-rise px-5 py-3 text-center" role="status">
            {t('world.gatePrompt', { name: t(`world.gate.${nearGate}` as MessageKey) })}
          </Glass>
        )}
        {statusOpen && <StatusPanel onClose={() => setStatusOpen(false)} />}
        <FishingPanel />
        <UtilityPanel room={room} selfName={user.displayName ?? ''} />
        <GamePanel />
        <DeskPanel room={room} />
        {(chatOpen || peopleOpen) && (
          <div className="flex w-full flex-col items-stretch gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>{chatOpen && <ChatPanel />}</div>
            <div>
              {peopleOpen && <PeoplePanel selfName={user.displayName ?? ''} selfLook={character} />}
            </div>
          </div>
        )}
        <ReactionPicker />
        <div className="flex w-full flex-col items-start gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
          <div className="sm:flex-1">{touch && <Joystick label={t('world.joystick')} />}</div>
          {/* On a phone the bar takes the full width and scrolls sideways when it does not fit. */}
          <Glass className="pointer-events-auto flex min-w-0 max-w-full items-center gap-1 self-stretch overflow-x-auto rounded-full p-1.5 [scrollbar-width:none] sm:self-auto">
            <ToolButton
              label={t('toolbar.chat')}
              active={chatOpen}
              badge={unread}
              onClick={() => setChatOpen(!chatOpen)}
              icon={<ChatIcon />}
            />
            <ToolButton
              label={t('toolbar.people')}
              active={peopleOpen}
              count={peopleCount}
              onClick={() => setPeopleOpen((v) => !v)}
              icon={<PeopleIcon />}
            />
            <ToolButton
              label={t('toolbar.status')}
              active={statusOpen}
              onClick={() => setStatusOpen((v) => !v)}
              icon={<span className="text-base leading-none">{STATUS_EMOJI[myStatus]}</span>}
            />
            <ToolButton
              label={`${t('toolbar.react')} (R)`}
              active={reactionsOpen}
              onClick={toggleReactions}
              icon={<span className="text-base leading-none">😊</span>}
              compact
            />
            <VoiceButtons room={room} />
            <ToolButton
              label={t('toolbar.fish')}
              active={fishingOpen !== null}
              onClick={() => toggleFishing('bag')}
              icon={<span className="text-base leading-none">🎣</span>}
            />
            <ToolButton
              label={t('toolbar.character')}
              onClick={onEditCharacter}
              icon={<CharacterIcon />}
            />
            <span className="mx-0.5 h-6 w-px bg-ink/10" />
            <ToolButton
              label={`${t('toolbar.map')} (M)`}
              active={mapOpen}
              onClick={toggleMap}
              icon={<MapIcon />}
              compact
            />
            <ToolButton
              label={t(muted ? 'toolbar.unmute' : 'toolbar.mute')}
              active={muted}
              onClick={toggleMute}
              icon={muted ? <MutedIcon /> : <SoundIcon />}
              compact
            />
            <ToolButton
              label={`${t('toolbar.help')} (?)`}
              active={helpOpen}
              onClick={() => toggleUtil('help')}
              icon={<span className="w-5 text-center font-bold text-base leading-none">?</span>}
              compact
            />
          </Glass>
          <div className="hidden flex-1 justify-end sm:flex">
            {!touch && (
              <Glass className="hidden max-w-xs px-4 py-2 text-muted-dark text-sm 2xl:block">
                {t('world.hint')}
              </Glass>
            )}
          </div>
        </div>
      </div>
      <BigScreen />
    </div>
  );
}

function ToolButton({
  label,
  icon,
  onClick,
  active,
  badge,
  count,
  compact,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  active?: boolean;
  badge?: number;
  count?: number;
  /** Icon only (the label is the tooltip). */
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={label}
      aria-label={label}
      className={`relative flex h-11 items-center gap-2 rounded-full font-semibold text-sm transition ${
        compact ? 'px-2.5 sm:px-3' : 'px-2.5 sm:px-4'
      } shrink-0 ${active ? 'bg-ink text-cream' : 'text-ink hover:bg-ink/5'}`}
    >
      {icon}
      {!compact && <span className="hidden whitespace-nowrap md:inline">{label}</span>}
      {count !== undefined && (
        <span
          className={`rounded-full px-1.5 text-xs tabular-nums ${active ? 'bg-cream/20' : 'bg-ink/10'}`}
        >
          {count}
        </span>
      )}
      {!!badge && (
        <span className="-top-1 -right-1 absolute flex h-5 min-w-5 items-center justify-center rounded-full bg-lantern px-1 text-cream text-xs tabular-nums">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  );
}

/** Voice belongs to the room: leave it when changing rooms or leaving the world. V toggles. */
function useVoiceHotkey(room: string) {
  useEffect(() => {
    void loadVoiceConfig();
  }, []);
  useEffect(() => {
    leaveVoiceIfNot(room);
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing(e) || e.code !== 'KeyV') return;
      e.preventDefault();
      voiceHotkey(room);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [room]);
  useEffect(() => () => void leaveVoice(), []);
}

/** Join voice; once in: microphone on/off and leave. */
function VoiceButtons({ room }: { room: string }) {
  const t = useT();
  const enabled = useVoice((s) => s.enabled);
  const state = useVoice((s) => s.state);
  if (!enabled) return null;
  if (state === 'off' || state === 'connecting') {
    return (
      <ToolButton
        label={state === 'connecting' ? t('voice.connecting') : `${t('voice.join')} (V)`}
        onClick={() => state === 'off' && void joinVoice(room)}
        icon={<HeadphonesIcon />}
      />
    );
  }
  return (
    <>
      <ToolButton
        label={`${t(state === 'on' ? 'voice.mute' : 'voice.unmute')} (V)`}
        active={state === 'on'}
        onClick={() => void toggleMic()}
        icon={state === 'on' ? <MicIcon /> : <MicOffIcon />}
        compact
      />
      <ToolButton
        label={t('voice.leave')}
        onClick={() => void leaveVoice()}
        icon={<LeaveIcon />}
        compact
      />
    </>
  );
}

/** Why voice is not working (no microphone, could not connect). */
function VoiceNotice() {
  const t = useT();
  const error = useVoice((s) => s.error);
  if (!error) return null;
  return (
    <Glass
      className="pointer-events-auto flex animate-rise items-center gap-3 py-2 pr-2 pl-5 text-sm"
      role="status"
    >
      {t(
        error === 'micDenied'
          ? 'voice.micDenied'
          : error === 'shareFailed'
            ? 'voice.shareFailed'
            : 'voice.failed',
      )}
      <Button
        variant="dark"
        className="h-9 px-4"
        onClick={() => useVoice.setState({ error: null })}
      >
        {t('common.ok')}
      </Button>
    </Glass>
  );
}

/** Connecting, reconnecting, or this account took over from another tab. */
function ConnectionNotice() {
  const t = useT();
  const status = usePresence((s) => s.status);
  if (status === 'online' || status === 'offline') return null;
  if (status === 'removed') {
    return (
      <Glass
        className="pointer-events-auto flex animate-rise items-center gap-3 py-2 pr-2 pl-5 text-sm"
        role="status"
      >
        {t('roomAdmin.youWereRemoved')}
        <Button variant="dark" className="h-9 px-4" onClick={() => navigate(MAIN_ROOM)}>
          {t('rooms.backToMain')}
        </Button>
      </Glass>
    );
  }
  if (status === 'roomGone') {
    return (
      <Glass
        className="pointer-events-auto flex animate-rise items-center gap-3 py-2 pr-2 pl-5 text-sm"
        role="status"
      >
        {t('rooms.gone')}
        <Button variant="dark" className="h-9 px-4" onClick={() => navigate(MAIN_ROOM)}>
          {t('rooms.backToMain')}
        </Button>
      </Glass>
    );
  }
  if (status === 'replaced') {
    return (
      <Glass
        className="pointer-events-auto flex animate-rise items-center gap-3 py-2 pr-2 pl-5 text-sm"
        role="status"
      >
        {t('presence.replaced')}
        <Button variant="dark" className="h-9 px-4" onClick={reclaimPresence}>
          {t('presence.useHere')}
        </Button>
      </Glass>
    );
  }
  return (
    <Glass
      className="flex animate-rise items-center gap-2 px-4 py-2 text-muted-dark text-sm"
      role="status"
    >
      <span className="size-2 animate-pulse rounded-full bg-ginkgo" />
      {t(status === 'connecting' ? 'presence.connecting' : 'presence.reconnecting')}
    </Glass>
  );
}

function Greeting({ name, area }: { name: string; area: string }) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const now = useWorldClock();
  const tag = locale === 'vi' ? 'vi-VN' : 'en-GB';
  const hour = now.getHours();
  const greeting =
    hour < 12
      ? 'home.greeting.morning'
      : hour < 18
        ? 'home.greeting.afternoon'
        : 'home.greeting.evening';
  const date = now.toLocaleDateString(tag, { weekday: 'long', day: 'numeric', month: 'long' });
  const hm = (d: Date) => d.toLocaleTimeString(tag, { hour: '2-digit', minute: '2-digit' });
  const times = sunTimes(now, WORLD_LOCATION.lat, WORLD_LOCATION.lng);
  const isNight = now < times.sunrise || now > times.sunset;
  const moon = moonIllumination(now);
  const tetLine = useTetLine();
  // Phones show a short card; a tap opens the rest (app name, sun and moon).
  const [more, setMore] = useState(false);
  const extra = more ? '' : 'max-sm:hidden short:hidden';

  return (
    <Glass className="pointer-events-auto relative max-w-md animate-rise px-4 py-2.5 sm:px-5 sm:py-4 short:px-4 short:py-2.5">
      <button
        type="button"
        onClick={() => setMore((v) => !v)}
        className="absolute inset-0 rounded-[inherit] sm:hidden short:block"
        aria-label={t('world.greetingMore')}
        aria-expanded={more}
      />
      <p className={`flex items-center gap-2 font-medium text-muted-dark text-sm ${extra}`}>
        <span className="inline-block size-2.5 rounded-full border-2 border-moss" />
        {APP_NAME}
        {timeIsOverridden && (
          <span className="rounded-full bg-ginkgo/40 px-2 py-0.5 text-ink text-xs">
            {t('sky.preview')}
          </span>
        )}
      </p>
      <h1 className="font-semibold text-base tracking-tight sm:mt-1 sm:text-2xl short:mt-0 short:text-base">
        <span className="mr-2 font-semibold tabular-nums sm:hidden short:inline">{hm(now)}</span>
        {t(greeting, { name })}
      </h1>
      <p className="mt-0.5 text-muted-dark text-xs sm:text-sm short:text-xs">
        <span className="capitalize">{date}</span> · {area}
      </p>
      {tetLine && <p className="mt-0.5 font-medium text-[#c8282a] text-sm">{tetLine}</p>}
      <p
        className={`mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink/80 text-sm ${extra}`}
      >
        <span className="font-semibold text-ink tabular-nums">{hm(now)}</span>
        <span className="flex items-center gap-1.5">
          <SunIcon />
          {t('sky.sunrise', { time: hm(times.sunrise) })} ·{' '}
          {t('sky.sunset', { time: hm(times.sunset) })}
        </span>
        {isNight && (
          <span className="flex items-center gap-1.5">
            <MoonIcon />
            {t(`sky.moon.${moonPhaseName(moon.phase)}` as MessageKey)} ·{' '}
            {Math.round(moon.fraction * 100)}%
          </span>
        )}
      </p>
    </Glass>
  );
}

/** Re-renders as the world clock moves: every 20 s live, faster when time is sped up. */
function useWorldClock() {
  const [now, setNow] = useState(worldNow);
  useEffect(() => {
    const id = setInterval(() => setNow(worldNow()), timeIsOverridden ? 1000 : 20_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const ICON = {
  viewBox: '0 0 24 24',
  className: 'size-5',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

function RoomsIcon() {
  return (
    <svg aria-hidden {...ICON} className="size-4">
      <path d="M3 10.5 12 4l9 6.5M5 9v11h14V9M10 20v-5h4v5" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg aria-hidden {...ICON} className="size-4">
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14a6.5 6.5 0 0 1 3 6" />
    </svg>
  );
}

function MapIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4ZM9 4v13.5M15 6.5V20" />
    </svg>
  );
}

function SoundIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </svg>
  );
}

function MutedIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </svg>
  );
}

function HeadphonesIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
      <rect x="3" y="14" width="4" height="6" rx="1.5" />
      <rect x="17" y="14" width="4" height="6" rx="1.5" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </svg>
  );
}

function MicOffIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <path d="M15 9.5V6a3 3 0 0 0-5.6-1.5M9 9v2a3 3 0 0 0 4.6 2.5" />
      <path d="M5.5 11a6.5 6.5 0 0 0 10.4 5.2M18.5 11a6.4 6.4 0 0 1-.6 2.7M12 17.5V21M4 4l16 16" />
    </svg>
  );
}

function LeaveIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <path d="M3.5 13.5c5-4.5 12-4.5 17 0l-2.2 2.6-3.3-1.4v-2.4a9 9 0 0 0-6 0v2.4l-3.3 1.4z" />
    </svg>
  );
}

function CharacterIcon() {
  return (
    <svg aria-hidden {...ICON}>
      <circle cx="12" cy="7.5" r="4" />
      <path d="M5 21v-1.5A5.5 5.5 0 0 1 10.5 14h3a5.5 5.5 0 0 1 5.5 5.5V21" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-4 text-ginkgo"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="4" fill="currentColor" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-4 text-muted-dark" fill="currentColor">
      <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
    </svg>
  );
}
