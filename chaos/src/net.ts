import type { Action, View } from './shared/types';

export interface Session {
  code: string;
  playerId: string;
  token: string;
}

const KEY = 'chaos.session';
const PLAYED = 'chaos.played';

export const loadSession = (): Session | null => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return s && s.code && s.playerId && s.token ? s : null;
  } catch {
    return null;
  }
};
export const saveSession = (s: Session) => localStorage.setItem(KEY, JSON.stringify(s));
export const clearSession = () => localStorage.removeItem(KEY);

export const playedConcepts = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(PLAYED) ?? '[]');
  } catch {
    return [];
  }
};
export const markPlayed = (id: string) => {
  const all = new Set(playedConcepts());
  all.add(id);
  localStorage.setItem(PLAYED, JSON.stringify([...all]));
};

export type Reply =
  | { ok: true; view: View; playerId?: string; token?: string; unchanged?: false }
  | { ok: true; unchanged: true; now: number; version: number }
  | { ok: false; error: string; status: number };

async function post(body: unknown): Promise<Reply> {
  try {
    const res = await fetch('/api/chaos', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json.error ?? 'Something went wrong.', status: res.status };
    return { ok: true, ...json };
  } catch {
    return { ok: false, error: 'Can\'t reach the game. Check your connection.', status: 0 };
  }
}

export const createRoom = (name: string, hostCode: string) => post({ op: 'create', name, hostCode });
export const joinRoom = (code: string, name: string) => post({ op: 'join', code, name });
export const fetchState = (s: Session, since?: number) => post({ op: 'state', ...s, since });
export const sendAction = (s: Session, action: Action) => post({ op: 'act', ...s, action });

export function joinUrl(code: string): string {
  return `${location.origin}${import.meta.env.BASE_URL}?room=${code}`;
}
