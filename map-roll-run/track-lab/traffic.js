/* Ring traffic simulation: one lap of the outer ring with the occupancy and hit rules.
 * Space holds one vehicle (car or bus) plus any number of walkers.
 * A car or bus moving into an occupied vehicle space must hit it: 2 hits dislodge a car, 3 a bus.
 * Each hit uses one step of the roll. The final hit moves the attacker in, and the dislodged vehicle drops back one space
 * and skips its next chance. Moving into a walker costs no step but the walker skips its next chance.
 * Walkers may leave the ring after halfway (shortcut), which saves a few spaces and takes them out of traffic. */
(function (root) {
  const M = root.MRR;
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const d6 = r => 1 + Math.floor(r() * 6);
  function roll(t, r, halve) { const a = d6(r); let v = t === 'H' ? a : t === 'C' ? a + d6(r) : Math.max(a, d6(r)); return v; }

  function play(cfg, r) {
    const { types, S, shortcut, saving } = cfg, N = types.length, Lr = 6 * S, gates = M.activeGates(N, S);
    const co = Array.from({ length: Lr }, () => []), veh = new Array(Lr).fill(null), walk = Array.from({ length: Lr }, () => []);
    const P = types.map((t, i) => ({ t, i, pos: 0, idx: (6 * gates[i]) % Lr, skip: 0, dmg: 0, off: false, done: 0, turns: 0, skips: 0, hit: 0, hitsMade: 0 }));
    P.forEach(p => { if (p.t === 'H') walk[p.idx].push(p); else veh[p.idx] = p; });
    let left = N, round = 0;
    // a hit piece is shifted just outside the ring (repair), loses one chance, then re-enters at the nearest free place behind
    const repair = (q, at) => { if (q.t === 'H') walk[at].splice(walk[at].indexOf(q), 1); else leave(q); q.rep = true; q.repIdx = at; q.skip = 1; q.hit++; };
    const hurtWalkers = at => walk[at].slice().forEach(w => repair(w, at));
    const reenter = q => {
      q.rep = false;
      if (q.t === 'H') { q.idx = q.repIdx; walk[q.idx].push(q); return; }
      enter(q, q.repIdx); // a repaired piece shares its old space if another vehicle has moved in
    };
    const leave = p => { if (veh[p.idx] === p) veh[p.idx] = co[p.idx].shift() || null; else { const k = co[p.idx].indexOf(p); if (k >= 0) co[p.idx].splice(k, 1); } };
    const enter = (p, at) => { p.idx = at; if (veh[at]) co[at].push(p); else veh[at] = p; };
    const finish = (p, round) => { p.done = round; left--; if (!p.off) { if (p.t === 'H') walk[p.idx].splice(walk[p.idx].indexOf(p), 1); else leave(p); } };
    while (left && round < 400) {
      round++;
      for (const p of P) {
        if (p.done) continue;
        p.dmg = 0;
        if (p.skip > 0) { p.skip--; p.skips++; if (p.skip === 0 && p.rep) reenter(p); continue; }
        let steps = roll(p.t, r);
        if (p.t === 'H') {
          for (; steps > 0 && !p.done; steps--) {
            if (p.off) { p.pos++; } else {
              walk[p.idx].splice(walk[p.idx].indexOf(p), 1); p.idx = (p.idx + 1) % Lr; p.pos++; walk[p.idx].push(p);
              if (shortcut && p.pos >= Lr / 2) { walk[p.idx].splice(walk[p.idx].indexOf(p), 1); p.off = true; p.pos += saving; }
            }
            if (p.pos >= Lr) finish(p, round);
          }
        } else {
          while (steps > 0 && !p.done) {
            if (p.pos + 1 >= Lr) { p.pos = Lr; finish(p, round); break; }
            const nx = (p.idx + 1) % Lr, v = veh[nx];
            if (v) {
              const need = v.t === 'C' ? 2 : 3; v.dmg++; steps--; p.hitsMade++;
              if (v.dmg >= need) { v.dmg = 0; repair(v, nx); leave(p); enter(p, nx); p.pos++; hurtWalkers(nx); }
            } else {
              leave(p); enter(p, nx); p.pos++; steps--;
              hurtWalkers(nx);
            }
          }
        }
      }
    }
    return P;
  }

  const cache = {};
  // mix: 'mixed' | 'H' | 'C' | 'B'. Returns per transport { turns, base, skips, hit } averaged over games.
  function sim(N, S, mix, shortcut, games, saving) {
    const key = [N, S, mix, shortcut, games, saving].join('|'); if (cache[key]) return cache[key];
    const r = rng(1234 + N * 97 + S), acc = {};
    ['H', 'C', 'B'].forEach(t => { acc[t] = { turns: 0, n: 0, skips: 0, hit: 0 }; });
    for (let g = 0; g < games; g++) {
      const types = Array.from({ length: N }, () => mix === 'mixed' ? ['H', 'C', 'B'][Math.floor(r() * 3)] : mix);
      play({ types, S, shortcut, saving }, r).forEach(p => { const a = acc[p.t]; a.turns += p.done; a.n++; a.skips += p.skips; a.hit += p.hit; });
    }
    const out = {};
    ['H', 'C', 'B'].forEach(t => {
      const a = acc[t]; if (!a.n) { out[t] = null; return; }
      // empty-ring baseline: the same engine with the player alone
      const rb = rng(99 + S), tot = { n: 0, turns: 0 };
      for (let g = 0; g < Math.max(200, games); g++) { const p = play({ types: [t], S, shortcut, saving }, rb)[0]; tot.turns += p.done; tot.n++; }
      out[t] = { turns: a.turns / a.n, base: tot.turns / tot.n, skips: a.skips / a.n, hit: a.hit / a.n, n: a.n };
    });
    return (cache[key] = out);
  }
  root.MRRT = { sim, play, rng };
})(typeof window !== 'undefined' ? window : globalThis);
