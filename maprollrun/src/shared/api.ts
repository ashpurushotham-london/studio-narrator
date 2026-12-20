import { botStep } from './bots';
import { act, type ActResult, cleanName, joinRoom, newRoom, randomId, tick, touch, viewFor, type Rng } from './engine';
import type { Action, Room, View } from './types';

/** Storage for rooms with optimistic concurrency (compare-and-swap on an etag). */
export interface RoomStore {
  get(code: string): Promise<{ room: Room; etag: string } | null>;
  /** Write the room. etag === null means "create only if it does not exist". Returns false on conflict. */
  put(code: string, room: Room, etag: string | null): Promise<boolean>;
}

export type ApiRequest =
  | { op: 'create'; name: string; hostCode?: string }
  | { op: 'join'; code: string; name: string }
  | { op: 'state'; code: string; playerId: string; token: string; since?: number }
  | { op: 'act'; code: string; playerId: string; token: string; action: Action };

export type ApiResponse =
  | { status: number; json: { error: string } }
  | { status: 200; json: { view: View; playerId?: string; token?: string } }
  | { status: 200; json: { unchanged: true; now: number; version: number } };

/** Only people who know this code can start a room. Guests join with the room code instead.
 *  The Netlify function can override it with the MAPROLLRUN_HOST_CODE environment variable. */
export const DEFAULT_HOST_CODE = 'MapRoll@2026';

export const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_TRIES = 14;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const err = (status: number, error: string): ApiResponse => ({ status, json: { error } });
const roomKey = (code: string) => `room-${code}`;

export function validCode(code: unknown): code is string {
  return typeof code === 'string' && /^\d{4}$/.test(code);
}

async function load(store: RoomStore, code: string, now: number) {
  const found = await store.get(roomKey(code));
  if (!found) return null;
  if (now - found.room.updatedAt > ROOM_TTL_MS) return null;
  return found;
}

export async function handle(store: RoomStore, req: ApiRequest, now: number, rng: Rng = Math.random, hostCode: string = DEFAULT_HOST_CODE): Promise<ApiResponse> {
  try {
    switch (req?.op) {
      case 'create':
        if (typeof req.hostCode !== 'string' || req.hostCode.trim() !== hostCode) return err(403, 'That host code is not right. Joining a game with a room code is open to everyone.');
        return await create(store, req.name, now, rng);
      case 'join':
        return await join(store, req.code, req.name, now, rng);
      case 'state':
        return await state(store, req, now, rng);
      case 'act':
        return await doAct(store, req, now, rng);
      default:
        return err(400, 'Unknown request.');
    }
  } catch (e) {
    console.error('maprollrun api error', e);
    return err(500, 'Something went wrong on our side. Try again.');
  }
}

async function create(store: RoomStore, rawName: string, now: number, rng: Rng): Promise<ApiResponse> {
  const name = cleanName(rawName);
  if (!name) return err(400, 'Pick a name between 1 and 14 characters.');
  for (let i = 0; i < 25; i++) {
    const code = String(1000 + Math.floor(rng() * 9000));
    const existing = await load(store, code, now);
    if (existing) continue;
    const { room, player } = newRoom(code, name, now, rng);
    // etag === null: only create if absent. If an expired room sits here we need to overwrite it.
    const stale = await store.get(roomKey(code));
    const ok = await store.put(roomKey(code), room, stale ? stale.etag : null);
    if (!ok) continue;
    return { status: 200, json: { view: viewFor(room, player.id, now), playerId: player.id, token: player.token } };
  }
  return err(503, 'Could not find a free room code. Try again.');
}

type Mutator<T> = (room: Room) => { changed: boolean; value: T };

/** Read-modify-write with retries so simultaneous players never overwrite each other. */
async function mutate<T>(
  store: RoomStore,
  code: string,
  now: number,
  fn: Mutator<T>,
): Promise<{ room: Room; value: T } | 'missing'> {
  for (let i = 0; i < MAX_TRIES; i++) {
    const found = await load(store, code, now);
    if (!found) return 'missing';
    const room = structuredClone(found.room);
    const { changed, value } = fn(room);
    if (!changed) return { room, value };
    if (await store.put(roomKey(code), room, found.etag)) return { room, value };
    await sleep(Math.random() * 25 * (i + 1)); // back off so racing players spread out
  }
  throw new Error('too much contention');
}

async function join(store: RoomStore, code: string, name: string, now: number, rng: Rng): Promise<ApiResponse> {
  if (!validCode(code)) return err(400, 'Room codes are 4 digits.');
  const out = await mutate(store, code, now, (room) => {
    const res = joinRoom(room, name, now, rng);
    return { changed: res.ok, value: res };
  });
  if (out === 'missing') return err(404, 'No room with that code. Check the digits and try again.');
  if (!out.value.ok) return err(409, out.value.error);
  return { status: 200, json: { view: viewFor(out.room, out.value.player.id, now), playerId: out.value.player.id, token: out.value.player.token } };
}

function authed(room: Room, playerId: string, token: string) {
  const p = room.players.find((x) => x.id === playerId);
  return !!p && typeof token === 'string' && p.token === token;
}

async function state(store: RoomStore, req: Extract<ApiRequest, { op: 'state' }>, now: number, rng: Rng): Promise<ApiResponse> {
  if (!validCode(req.code)) return err(400, 'Room codes are 4 digits.');
  const out = await mutate(store, req.code, now, (room) => {
    if (!authed(room, req.playerId, req.token)) return { changed: false, value: false };
    const a = touch(room, req.playerId, now);
    const b = tick(room, now, rng);
    const c = botStep(room, now, rng);
    return { changed: a || b || c, value: true };
  });
  if (out === 'missing') return err(404, 'This room has ended.');
  if (!out.value) return err(403, 'You are not in this room any more.');
  if (req.since !== undefined && req.since === out.room.version) {
    return { status: 200, json: { unchanged: true, now, version: out.room.version } };
  }
  return { status: 200, json: { view: viewFor(out.room, req.playerId, now) } };
}

async function doAct(store: RoomStore, req: Extract<ApiRequest, { op: 'act' }>, now: number, rng: Rng): Promise<ApiResponse> {
  if (!validCode(req.code)) return err(400, 'Room codes are 4 digits.');
  const out = await mutate<ActResult | 'auth'>(store, req.code, now, (room) => {
    if (!authed(room, req.playerId, req.token)) return { changed: false, value: 'auth' };
    touch(room, req.playerId, now);
    tick(room, now, rng);
    const res = act(room, req.playerId, req.action, now, rng);
    return { changed: true, value: res };
  });
  if (out === 'missing') return err(404, 'This room has ended.');
  if (out.value === 'auth') return err(403, 'You are not in this room any more.');
  if (!out.value.ok) return err(400, out.value.error);
  return { status: 200, json: { view: viewFor(out.room, req.playerId, now) } };
}

export { randomId };
