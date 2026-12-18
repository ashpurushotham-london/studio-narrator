import { getStore } from '@netlify/blobs';
import type { RoomStore } from './api';
import type { Room } from './types';

/** Room storage on Netlify Blobs, with compare-and-swap writes via ETags. */
export function blobsStore(): RoomStore {
  const store = getStore({ name: 'maprollrun-rooms', consistency: 'strong' });
  return {
    async get(code) {
      const found = await store.getWithMetadata(code, { type: 'json', consistency: 'strong' });
      if (!found || !found.etag) return null;
      return { room: found.data as Room, etag: found.etag };
    },
    async put(code, room, etag) {
      const res = await store.setJSON(code, room, etag === null ? { onlyIfNew: true } : { onlyIfMatch: etag });
      return res.modified;
    },
  };
}
