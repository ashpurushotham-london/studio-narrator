import type { RoomStore } from './api';
import type { Room } from './types';

/** In-memory store used by tests and by the local dev server. */
export class MemoryStore implements RoomStore {
  private rooms = new Map<string, { room: Room; n: number }>();

  async get(code: string) {
    const f = this.rooms.get(code);
    return f ? { room: structuredClone(f.room), etag: String(f.n) } : null;
  }

  async put(code: string, room: Room, etag: string | null) {
    const f = this.rooms.get(code);
    if (etag === null ? !!f : !f || String(f.n) !== etag) return false;
    this.rooms.set(code, { room: structuredClone(room), n: (f?.n ?? 0) + 1 });
    return true;
  }
}
