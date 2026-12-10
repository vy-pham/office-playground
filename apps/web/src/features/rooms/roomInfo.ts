import { MAIN_ROOM, type RoomsResponse, type RoomView } from '@playground/shared';
import { create } from 'zustand';
import { api } from '../../stores/session';

/** The room you are in (its name, description, whether you own it), or null in the main one. */
export const useRoomInfo = create<{ room: RoomView | null }>(() => ({ room: null }));

let asked = 0;

/** Fetches the room again (on entering it, and when its owner changes it). */
export async function loadRoomInfo(id: string) {
  const ticket = ++asked;
  if (id === MAIN_ROOM) {
    useRoomInfo.setState({ room: null });
    return;
  }
  try {
    const res = await api.request<RoomsResponse>('/rooms');
    if (ticket !== asked) return;
    useRoomInfo.setState({ room: res.rooms.find((r) => r.id === id) ?? null });
  } catch {
    // Not fatal: the id is shown instead of the name.
  }
}
