import {
  AGENDAS,
  CONCEPTS,
  AWARD_CATEGORIES,
  MISSIONS,
  ROLES,
  getConcept,
  ideasFor,
  type Card,
  type Prompt,
} from './content';
import {
  AVATARS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type Action,
  type AwardResult,
  type ResultMission,
  type Award,
  type Pace,
  type Phase,
  type PlayerState,
  type Room,
  type Round,
  type RoundKind,
  type RoundResult,
  type View,
  type ViewPlayer,
  type ViewRound,
} from './types';

export type Rng = () => number;

export const CONNECTED_MS = 25_000;
export const TOUCH_MS = 8_000;

export const PACES: Record<Pace, { label: string; blurb: string; secs: Record<'intro' | 'discuss1' | 'discuss2' | 'guess' | 'verdict' | 'awards', number> }> = {
  quick: { label: 'Quick', blurb: '~8 min', secs: { intro: 90, discuss1: 120, discuss2: 90, guess: 75, verdict: 75, awards: 45 } },
  standard: { label: 'Standard', blurb: '~12 min', secs: { intro: 150, discuss1: 180, discuss2: 120, guess: 120, verdict: 100, awards: 60 } },
  chatty: { label: 'Chatty', blurb: '~18 min', secs: { intro: 210, discuss1: 300, discuss2: 180, guess: 150, verdict: 130, awards: 90 } },
};

// ---------- helpers ----------

export function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randomId(rng: Rng, len = 10): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(rng() * chars.length)];
  return s;
}

export function isConnected(p: PlayerState, now: number): boolean {
  return now - p.lastSeen < CONNECTED_MS;
}

function bump(room: Room, now: number) {
  room.version += 1;
  room.updatedAt = now;
}

export function kindsFor(rounds: 2 | 3): RoundKind[] {
  return rounds === 3 ? ['secret', 'scenario', 'hybrid'] : ['secret', 'hybrid'];
}

function hasGuessing(kind: RoundKind) {
  return kind !== 'scenario';
}

// ---------- room lifecycle ----------

export function newRoom(code: string, hostName: string, now: number, rng: Rng): { room: Room; player: PlayerState } {
  const player = makePlayer(hostName, 0, now, rng);
  const room: Room = {
    code,
    version: 1,
    createdAt: now,
    updatedAt: now,
    hostId: player.id,
    phase: 'lobby',
    conceptId: null,
    settings: { pace: 'standard', rounds: 3 },
    players: [player],
    roundIndex: 0,
    kinds: kindsFor(3),
    rounds: [],
    used: [],
    groupPlans: 0,
    awardVotes: {},
    awardDone: {},
    awardResult: null,
    phaseStartedAt: now,
    phaseEndsAt: null,
  };
  return { room, player };
}

function makePlayer(name: string, avatar: number, now: number, rng: Rng): PlayerState {
  return {
    id: randomId(rng, 8),
    name,
    avatar,
    token: randomId(rng, 20),
    joinedAt: now,
    lastSeen: now,
    score: 0,
    stats: emptyStats(),
  };
}

export function emptyStats() {
  return { guessesRight: 0, caught: 0, votes: 0, funny: 0, stuck: 0, missions: 0 };
}

export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name.length < 1 || name.length > 14) return null;
  return name;
}

export type JoinResult = { ok: true; player: PlayerState } | { ok: false; error: string };

/** Add a player in the lobby, or reclaim the seat of a disconnected player once a game has started. */
export function joinRoom(room: Room, rawName: unknown, now: number, rng: Rng): JoinResult {
  const name = cleanName(rawName);
  if (!name) return { ok: false, error: 'Pick a name between 1 and 14 characters.' };
  const clash = room.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (room.phase !== 'lobby') {
    if (clash && !isConnected(clash, now)) {
      clash.token = randomId(rng, 20); // reclaim the seat; the old device is locked out
      clash.lastSeen = now;
      bump(room, now);
      return { ok: true, player: clash };
    }
    return { ok: false, error: clash ? 'That player is still connected.' : 'This game has already started.' };
  }
  if (clash) return { ok: false, error: 'Someone already has that name. Try another.' };
  if (room.players.length >= MAX_PLAYERS) return { ok: false, error: 'This room is full (10 players).' };
  const taken = new Set(room.players.map((p) => p.avatar));
  let avatar = AVATARS.findIndex((_, i) => !taken.has(i));
  if (avatar < 0) avatar = room.players.length % AVATARS.length;
  const player = makePlayer(name, avatar, now, rng);
  room.players.push(player);
  bump(room, now);
  return { ok: true, player };
}

/** Record that a player is still around. Returns true when the room changed. */
export function touch(room: Room, playerId: string, now: number): boolean {
  const p = room.players.find((x) => x.id === playerId);
  if (!p || now - p.lastSeen < TOUCH_MS) return false;
  p.lastSeen = now;
  room.updatedAt = now; // no version bump: nothing visible to others changed
  return true;
}

// ---------- rounds ----------

function pickPrompt(room: Room, pool: Prompt[], rng: Rng): Prompt {
  const fresh = pool.filter((p) => !room.used.includes(p.id));
  const choices = fresh.length ? fresh : pool;
  return choices[Math.floor(rng() * choices.length)];
}

function cardsFor(kind: RoundKind, conceptId: string): Card[] {
  if (kind === 'secret') return getConcept(conceptId)!.secretCards;
  return kind === 'scenario' ? ROLES : AGENDAS;
}

function promptPool(kind: RoundKind, conceptId: string): Prompt[] {
  const c = getConcept(conceptId)!;
  return kind === 'secret' ? c.secretTopics : kind === 'scenario' ? c.scenarios : c.hybrids;
}

function startRound(room: Room, now: number, rng: Rng) {
  const kind = room.kinds[room.roundIndex];
  const conceptId = room.conceptId!;
  const prompt = pickPrompt(room, promptPool(kind, conceptId), rng);
  room.used.push(prompt.id);
  const deck = shuffle(cardsFor(kind, conceptId), rng);
  const assignments: Round['assignments'] = {};
  room.players.forEach((p, i) => {
    const c = deck[i % deck.length];
    assignments[p.id] = { id: c.id, title: c.title, how: c.how, example: c.example ?? '' };
  });
  const round: Round = {
    kind,
    promptId: prompt.id,
    prompt: prompt.prompt,
    twist: prompt.twist,
    example: prompt.example ?? '',
    twistNote: prompt.twistNote ?? '',
    assignments,
    ready: {},
    guesses: {},
    missions: [],
    accusations: {},
    sirens: 0,
    verdicts: {},
    verdictDone: {},
    guessDone: {},
    plan: false,
    result: null,
  };
  room.rounds[room.roundIndex] = round;
  setPhase(room, 'intro', now);
}

function setPhase(room: Room, phase: Phase, now: number) {
  room.phase = phase;
  room.phaseStartedAt = now;
  const secs = PACES[room.settings.pace].secs;
  room.phaseEndsAt =
    phase === 'intro' || phase === 'discuss1' || phase === 'discuss2' || phase === 'guess' || phase === 'verdict' || phase === 'awards'
      ? now + secs[phase] * 1000
      : null;
  bump(room, now);
}

function currentRound(room: Room): Round | null {
  return room.rounds[room.roundIndex] ?? null;
}

function connectedIds(room: Room, now: number): string[] {
  return room.players.filter((p) => isConnected(p, now)).map((p) => p.id);
}

function allDone(room: Room, done: Record<string, boolean>, now: number): boolean {
  const ids = connectedIds(room, now);
  return ids.length > 0 && ids.every((id) => done[id]);
}

function shouldAdvance(room: Room, now: number): boolean {
  const r = currentRound(room);
  if (!r) return false;
  const timeUp = room.phaseEndsAt !== null && now >= room.phaseEndsAt;
  switch (room.phase) {
    case 'intro':
      return timeUp || allDone(room, r.ready, now);
    case 'discuss1':
    case 'discuss2':
      return timeUp;
    case 'guess':
      return timeUp || allDone(room, r.guessDone, now);
    case 'awards':
      return timeUp || allDone(room, room.awardDone, now);
    case 'verdict': {
      if (timeUp) return true;
      const needed = connectedIds(room, now).filter((id) => needsVerdict(r, id, room));
      return needed.length === 0 || needed.every((id) => r.verdictDone[id]);
    }
    default:
      return false;
  }
}

function advance(room: Room, now: number, rng: Rng) {
  const r = currentRound(room)!;
  switch (room.phase) {
    case 'intro':
      assignMissions(room, r, now, rng);
      return setPhase(room, 'discuss1', now);
    case 'discuss1':
      return setPhase(room, 'discuss2', now);
    case 'discuss2':
      if (hasGuessing(r.kind)) return setPhase(room, 'guess', now);
      return finishDiscussion(room, r, now);
    case 'guess':
      return finishDiscussion(room, r, now);
    case 'verdict':
      scoreRound(room);
      return setPhase(room, 'reveal', now);
    case 'awards':
      scoreAwards(room);
      return setPhase(room, 'final', now);
    case 'reveal':
      if (room.roundIndex + 1 >= room.kinds.length) {
        // one awards vote for the whole game (needs someone to vote for)
        return setPhase(room, room.players.length >= 2 ? 'awards' : 'final', now);
      }
      room.roundIndex += 1;
      return startRound(room, now, rng);
    default:
      return;
  }
}

// ---------- missions & verdicts ----------

function fillTemplate(t: string, vars: Record<string, string>) {
  return t.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

/** Pick performers and targets and decide when each pop-up appears. */
function assignMissions(room: Room, r: Round, now: number, rng: Rng) {
  const n = room.players.length >= 5 ? 2 : 1;
  const order = shuffle(room.players, rng);
  const cards = shuffle(MISSIONS, rng);
  const discussMs = PACES[room.settings.pace].secs.discuss1 * 1000;
  r.missions = [];
  for (let i = 0; i < n; i++) {
    const performer = order[i * 2];
    const target = order[i * 2 + 1];
    if (!performer || !target) break;
    const card = cards[i];
    r.missions.push({
      id: `m${i}`,
      performerId: performer.id,
      targetId: target.id,
      text: fillTemplate(card.text, { t: target.name }),
      question: fillTemplate(card.question, { p: performer.name }),
      popAt: now + Math.round(discussMs * (0.1 + rng() * 0.4)),
      popped: false,
      status: 'new',
      answer: null,
    });
  }
}

function voidUnpoppedMissions(r: Round) {
  for (const m of r.missions) if (!m.popped) m.status = 'skipped';
}

/** Does this player have anything to answer in the verdict step? */
function needsVerdict(r: Round, id: string, _room?: Room): boolean {
  if (r.kind !== 'scenario') return true;
  return r.missions.some((m) => m.status !== 'skipped' && m.targetId === id);
}

/** After the chat (and guessing): the secrets come out in the verdict step, unless there is nothing to answer. */
function finishDiscussion(room: Room, r: Round, now: number) {
  voidUnpoppedMissions(r);
  if (r.kind !== 'scenario' || r.missions.some((m) => m.status !== 'skipped')) return setPhase(room, 'verdict', now);
  scoreRound(room);
  return setPhase(room, 'reveal', now);
}

function scoreAwards(room: Room) {
  const categories: AwardResult['categories'] = AWARD_CATEGORIES.map((cat) => {
    const tally: Record<string, number> = {};
    for (const [voterId, v] of Object.entries(room.awardVotes)) {
      const target = v[cat.id];
      if (target && target !== voterId && room.players.some((p) => p.id === target)) tally[target] = (tally[target] ?? 0) + 1;
    }
    const max = Math.max(0, ...Object.values(tally));
    const winners = max > 0 ? Object.keys(tally).filter((id) => tally[id] === max) : [];
    for (const [id, n] of Object.entries(tally)) {
      const p = room.players.find((x) => x.id === id);
      if (p) {
        p.stats.votes += n;
        if (cat.id === 'funny') p.stats.funny += n;
      }
    }
    for (const id of winners) {
      const p = room.players.find((x) => x.id === id);
      if (p) p.score += 2;
    }
    return { id: cat.id, label: cat.label, winners, tally };
  });
  room.awardResult = { categories };
}

// ---------- scoring ----------

function scoreRound(room: Room) {
  const r = currentRound(room)!;
  const gained: Record<string, number> = {};
  room.players.forEach((p) => (gained[p.id] = 0));
  const guessedBy: Record<string, string[]> = {};
  room.players.forEach((p) => (guessedBy[p.id] = []));

  if (hasGuessing(r.kind)) {
    for (const [guesserId, guesses] of Object.entries(r.guesses)) {
      const guesser = room.players.find((p) => p.id === guesserId);
      if (!guesser) continue;
      for (const [targetId, optionId] of Object.entries(guesses)) {
        if (targetId === guesserId) continue;
        if (r.assignments[targetId]?.id === optionId) {
          gained[guesserId] += 1;
          guesser.stats.guessesRight += 1;
          guessedBy[targetId].push(guesserId);
          const target = room.players.find((p) => p.id === targetId);
          if (target) target.stats.caught += 1;
        }
      }
    }
  }

  // Did they play their secret? Decided by the other players, once the secrets are out.
  const verdictTally: RoundResult['verdicts'] = {};
  if (hasGuessing(r.kind)) {
    for (const p of room.players) {
      let yes = 0;
      let total = 0;
      for (const [judgeId, v] of Object.entries(r.verdicts)) {
        if (judgeId === p.id || !(p.id in v)) continue;
        total += 1;
        if (v[p.id]) yes += 1;
      }
      verdictTally[p.id] = { yes, total };
      if (total > 0 && yes * 2 > total) {
        gained[p.id] += 1;
        p.stats.stuck += 1;
      }
    }
  }

  // Secret missions: pulled off unnoticed = point for the performer; spotted = point for the spotters.
  const missionResults: ResultMission[] = [];
  for (const m of r.missions) {
    let outcome: ResultMission['outcome'] = 'skipped';
    let caughtBy: string[] = [];
    if (m.status !== 'skipped') {
      if (m.answer !== true) outcome = 'denied';
      else {
        caughtBy = Object.entries(r.accusations)
          .filter(([accuser, suspect]) => suspect === m.performerId && accuser !== m.performerId && accuser !== m.targetId)
          .map(([accuser]) => accuser);
        if (caughtBy.length) {
          outcome = 'caught';
          for (const id of caughtBy) gained[id] += 1;
        } else {
          outcome = 'success';
          gained[m.performerId] += 1;
          const p = room.players.find((x) => x.id === m.performerId);
          if (p) p.stats.missions += 1;
        }
      }
    }
    missionResults.push({ performerId: m.performerId, targetId: m.targetId, text: m.text, outcome, caughtBy });
  }

  if (r.plan) room.groupPlans += 1;
  for (const p of room.players) p.score += gained[p.id] ?? 0;

  r.result = {
    reveal: room.players.map((p) => ({
      playerId: p.id,
      title: r.assignments[p.id].title,
      how: r.assignments[p.id].how,
      guessedBy: guessedBy[p.id],
    })),
    gained,
    plan: r.plan,
    verdicts: verdictTally,
    missions: missionResults,
  };
}

// ---------- tick (time-driven changes) ----------

/** Apply anything that is due because time has passed. Returns true if the room changed. */
export function tick(room: Room, now: number, rng: Rng): boolean {
  let changed = false;
  const host = room.players.find((p) => p.id === room.hostId);
  if (!host || !isConnected(host, now)) {
    const next = room.players.filter((p) => isConnected(p, now)).sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (next && next.id !== room.hostId) {
      room.hostId = next.id;
      bump(room, now);
      changed = true;
    }
  }
  const round = currentRound(room);
  if (round && (room.phase === 'discuss1' || room.phase === 'discuss2' || room.phase === 'guess')) {
    for (const m of round.missions) {
      if (!m.popped && now >= m.popAt) {
        m.popped = true;
        bump(room, now);
        changed = true;
      }
    }
  }
  for (let i = 0; i < 6 && shouldAdvance(room, now); i++) {
    advance(room, now, rng);
    changed = true;
  }
  return changed;
}

// ---------- actions ----------

export type ActResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): ActResult => ({ ok: false, error });

export function act(room: Room, playerId: string, a: Action, now: number, rng: Rng): ActResult {
  const me = room.players.find((p) => p.id === playerId);
  if (!me) return fail('You are not in this room.');
  const isHost = room.hostId === playerId;
  const r = currentRound(room);

  switch (a.type) {
    case 'setConcept': {
      if (!isHost) return fail('Only the host can do that.');
      if (room.phase !== 'lobby') return fail('The game has already started.');
      if (!CONCEPTS.some((c) => c.id === a.conceptId)) return fail('Unknown concept.');
      room.conceptId = a.conceptId;
      bump(room, now);
      return { ok: true };
    }
    case 'setSettings': {
      if (!isHost) return fail('Only the host can do that.');
      if (typeof a.easy === 'boolean') room.settings.easy = a.easy; // can change at any time
      if (room.phase !== 'lobby' && (a.pace || a.rounds)) return fail('The game has already started.');
      if (a.pace && PACES[a.pace]) room.settings.pace = a.pace;
      if (a.rounds === 2 || a.rounds === 3) {
        room.settings.rounds = a.rounds;
        room.kinds = kindsFor(a.rounds);
      }
      bump(room, now);
      return { ok: true };
    }
    case 'kick': {
      if (!isHost) return fail('Only the host can do that.');
      if (room.phase !== 'lobby') return fail('Players can only be removed in the lobby.');
      if (a.targetId === playerId) return fail('You cannot remove yourself.');
      room.players = room.players.filter((p) => p.id !== a.targetId);
      bump(room, now);
      return { ok: true };
    }
    case 'leave': {
      if (room.phase !== 'lobby') return fail('You cannot leave once the game has started.');
      room.players = room.players.filter((p) => p.id !== playerId);
      if (room.hostId === playerId && room.players.length) room.hostId = room.players[0].id;
      bump(room, now);
      return { ok: true };
    }
    case 'start': {
      if (!isHost) return fail('Only the host can start the game.');
      if (room.phase !== 'lobby') return fail('The game has already started.');
      if (!room.conceptId) return fail('Pick a concept first.');
      if (room.players.length < MIN_PLAYERS) return fail(`You need at least ${MIN_PLAYERS} players.`);
      room.roundIndex = 0;
      room.rounds = [];
      room.used = [];
      room.groupPlans = 0;
      room.awardVotes = {};
      room.awardDone = {};
      room.awardResult = null;
      room.kinds = kindsFor(room.settings.rounds);
      startRound(room, now, rng);
      return { ok: true };
    }
    case 'ready': {
      if (!r || room.phase !== 'intro') return fail('Not now.');
      r.ready[playerId] = true;
      bump(room, now);
      if (shouldAdvance(room, now)) advance(room, now, rng);
      return { ok: true };
    }
    case 'guesses': {
      if (!r || room.phase !== 'guess') return fail('Guessing is closed.');
      const valid = new Set(Object.values(r.assignments).map((x) => x.id));
      const clean: Record<string, string> = {};
      for (const [target, option] of Object.entries(a.guesses ?? {})) {
        if (target !== playerId && room.players.some((p) => p.id === target) && valid.has(option)) clean[target] = option;
      }
      r.guesses[playerId] = clean;
      r.guessDone[playerId] = true;
      bump(room, now);
      if (shouldAdvance(room, now)) advance(room, now, rng);
      return { ok: true };
    }
    case 'awardVotes': {
      if (room.phase !== 'awards') return fail('Voting is closed.');
      const cats = new Set(AWARD_CATEGORIES.map((c) => c.id));
      const clean: Record<string, string> = {};
      for (const [cat, target] of Object.entries(a.votes ?? {})) {
        if (cats.has(cat) && target !== playerId && room.players.some((p) => p.id === target)) clean[cat] = target;
      }
      room.awardVotes[playerId] = clean;
      room.awardDone[playerId] = true;
      bump(room, now);
      if (shouldAdvance(room, now)) advance(room, now, rng);
      return { ok: true };
    }
    case 'mission': {
      const m = r?.missions.find((x) => x.performerId === playerId);
      if (!r || !m || !m.popped) return fail('You have no mission right now.');
      if (room.phase !== 'discuss1' && room.phase !== 'discuss2' && room.phase !== 'guess') return fail('Too late for that.');
      m.status = 'skipped';
      bump(room, now);
      return { ok: true };
    }
    case 'accuse': {
      if (!r || !['discuss1', 'discuss2', 'guess'].includes(room.phase)) return fail('Too late to accuse anyone.');
      if (playerId in r.accusations) return fail('You have already used your accusation this round.');
      if (a.suspectId === playerId || !room.players.some((p) => p.id === a.suspectId)) return fail('Pick another player.');
      r.accusations[playerId] = a.suspectId;
      r.sirens = (r.sirens ?? 0) + 1;
      bump(room, now);
      return { ok: true };
    }
    case 'verdict': {
      if (!r || room.phase !== 'verdict') return fail('Not now.');
      const clean: Record<string, boolean> = {};
      if (r.kind !== 'scenario') {
        for (const [pid, yes] of Object.entries(a.verdicts ?? {})) {
          if (pid !== playerId && room.players.some((p) => p.id === pid)) clean[pid] = !!yes;
        }
      }
      r.verdicts[playerId] = clean;
      for (const m of r.missions) {
        if (m.targetId === playerId && m.status !== 'skipped' && m.id in (a.answers ?? {})) m.answer = !!a.answers[m.id];
      }
      r.verdictDone[playerId] = true;
      bump(room, now);
      if (shouldAdvance(room, now)) advance(room, now, rng);
      return { ok: true };
    }
    case 'plan': {
      if (!isHost) return fail('Only the host can mark the group plan.');
      if (!r || r.kind === 'secret' || (room.phase !== 'verdict' && room.phase !== 'discuss2' && room.phase !== 'guess')) {
        return fail('Not now.');
      }
      r.plan = !!a.value;
      bump(room, now);
      return { ok: true };
    }
    case 'reroll': {
      if (!isHost) return fail('Only the host can swap the prompt.');
      if (!r || (room.phase !== 'intro' && room.phase !== 'discuss1')) return fail('Too late to swap the prompt.');
      const prompt = pickPrompt(room, promptPool(r.kind, room.conceptId!).filter((p) => p.id !== r.promptId), rng);
      r.promptId = prompt.id;
      r.prompt = prompt.prompt;
      r.twist = prompt.twist;
      r.example = prompt.example ?? '';
      r.twistNote = prompt.twistNote ?? '';
      room.used.push(prompt.id);
      bump(room, now);
      return { ok: true };
    }
    case 'next': {
      if (!isHost) return fail('Only the host can skip ahead.');
      if (!r || room.phase === 'lobby' || room.phase === 'final') return fail('Nothing to skip.');
      advance(room, now, rng);
      return { ok: true };
    }
    case 'again': {
      if (!isHost) return fail('Only the host can start a new game.');
      if (room.phase !== 'final') return fail('The game is not finished.');
      room.phase = 'lobby';
      room.conceptId = null;
      room.rounds = [];
      room.roundIndex = 0;
      room.used = [];
      room.groupPlans = 0;
      room.awardVotes = {};
      room.awardDone = {};
      room.awardResult = null;
      room.phaseEndsAt = null;
      room.phaseStartedAt = now;
      for (const p of room.players) {
        p.score = 0;
        p.stats = emptyStats();
      }
      bump(room, now);
      return { ok: true };
    }
    default:
      return fail('Unknown action.');
  }
}

// ---------- views ----------

function doneFor(room: Room, r: Round | null, id: string): boolean {
  if (!r) return false;
  if (room.phase === 'intro') return !!r.ready[id];
  if (room.phase === 'guess') return !!r.guessDone[id];
  if (room.phase === 'awards') return !!room.awardDone[id];
  if (room.phase === 'verdict') return !needsVerdict(r, id) || !!r.verdictDone[id];
  return false;
}

export function awardsFor(room: Room): Award[] {
  const awards: Award[] = [];
  const names = room.players;
  const top = (value: (p: PlayerState) => number, pick: 'max' | 'min') => {
    const vals = names.map(value);
    const best = pick === 'max' ? Math.max(...vals) : Math.min(...vals);
    return { best, ids: names.filter((p) => value(p) === best).map((p) => p.id) };
  };
  const guessRounds = room.kinds.filter(hasGuessing).length;
  const sleuth = top((p) => p.stats.guessesRight, 'max');
  if (sleuth.best > 0) {
    awards.push({ id: 'sleuth', title: 'Super Sleuth', blurb: 'Spotted the most secrets', playerIds: sleuth.ids, value: sleuth.best });
  }
  if (guessRounds > 0) {
    const poker = top((p) => p.stats.caught, 'min');
    if (poker.ids.length < names.length) {
      awards.push({ id: 'poker', title: 'Poker Face', blurb: 'Hardest secret to catch', playerIds: poker.ids, value: poker.best });
    }
  }
  const disguise = top((p) => p.stats.stuck, 'max');
  if (disguise.best > 0) {
    awards.push({ id: 'disguise', title: 'Master of Disguise', blurb: 'Played their secret best, say the others', playerIds: disguise.ids, value: disguise.best });
  }
  const fox = top((p) => p.stats.missions, 'max');
  if (fox.best > 0) {
    awards.push({ id: 'fox', title: 'Sneaky Fox', blurb: 'Pulled off the most secret missions', playerIds: fox.ids, value: fox.best });
  }
  return awards;
}

/** The room as one particular player is allowed to see it. Never leaks other players' secrets early. */
export function viewFor(room: Room, playerId: string, now: number): View {
  const r = currentRound(room);
  const revealed = room.phase === 'reveal' || room.phase === 'final';
  const secretsOut = revealed || room.phase === 'verdict';
  let round: ViewRound | null = null;
  if (r && room.phase !== 'lobby') {
    const mine = r.assignments[playerId] ?? { title: '', how: '', example: '' };
    const twistShown = room.phase !== 'intro' && room.phase !== 'discuss1';
    round = {
      kind: r.kind,
      prompt: r.prompt,
      twist: twistShown ? r.twist : null,
      twistNote: twistShown ? r.twistNote : null,
      ideas: room.settings.easy ? ideasFor(room.conceptId, r.promptId) : null,
      example: r.example,
      mine: { title: mine.title, how: mine.how, example: mine.example },
      options:
        room.phase === 'guess'
          ? shuffleStable(
              Object.entries(r.assignments)
                .filter(([pid]) => pid !== playerId)
                .map(([, a]) => ({ id: a.id, title: a.title, how: a.how })),
              room.code + r.promptId,
            )
          : [],
      myGuesses: r.guesses[playerId] ?? {},
      myVerdicts: r.verdicts[playerId] ?? {},
      secrets: secretsOut ? room.players.map((p) => ({ playerId: p.id, title: r.assignments[p.id].title, how: r.assignments[p.id].how })) : null,
      mission: (() => {
        const m = r.missions.find((x) => x.performerId === playerId && x.popped);
        return m ? { text: m.text, status: m.status } : null;
      })(),
      sirens: r.sirens ?? 0,
      canAccuse: ['discuss1', 'discuss2', 'guess'].includes(room.phase) && !(playerId in r.accusations),
      myAccusation: r.accusations[playerId] ?? null,
      questions:
        room.phase === 'verdict'
          ? r.missions
              .filter((m) => m.targetId === playerId && m.status !== 'skipped')
              .map((m) => ({ missionId: m.id, question: m.question, answer: m.answer }))
          : [],
      needsVerdict: needsVerdict(r, playerId),
      plan: r.plan,
      // points stay hidden until the final screen
      result: revealed && r.result ? (room.phase === 'final' ? r.result : { ...r.result, gained: {} }) : null,
    };
  }
  const players: ViewPlayer[] = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    score: room.phase === 'final' ? p.score : 0, // scores are only shown at the very end
    connected: isConnected(p, now),
    isHost: p.id === room.hostId,
    done: doneFor(room, r, p.id),
  }));
  return {
    code: room.code,
    version: room.version,
    now,
    youId: playerId,
    hostId: room.hostId,
    phase: room.phase,
    conceptId: room.conceptId,
    settings: room.settings,
    players,
    roundIndex: room.roundIndex,
    totalRounds: room.kinds.length,
    kinds: room.kinds,
    round,
    phaseStartedAt: room.phaseStartedAt,
    phaseEndsAt: room.phaseEndsAt,
    groupPlans: room.groupPlans,
    awards: room.phase === 'final' ? awardsFor(room) : null,
    awardCategories: AWARD_CATEGORIES,
    myAwardVotes: room.awardVotes[playerId] ?? {},
    awardResult: room.phase === 'final' ? room.awardResult : null,
  };
}

/** Deterministic shuffle so the option order is stable between polls. */
function shuffleStable<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const rng = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  return shuffle(arr, rng);
}
