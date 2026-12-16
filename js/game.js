// Pure game logic (no DOM): rules, expected-turns solver, AI policy and scoring.

export const REROLLS = 3;
export const MAX_SCORE = 1150; // 500 + 500 + 50 * REROLLS

export function jumps(board) {
  const map = {};
  for (const [a, b] of Object.entries(board.ladders)) map[+a] = b;
  for (const [a, b] of Object.entries(board.snakes)) map[+a] = b;
  return map;
}

// Where a piece at `pos` ends up after rolling `roll`.
// Returns { target, final, kind } where kind is 'ladder' | 'snake' | 'bounce' | 'move'.
export function landing(board, pos, roll) {
  const target = pos + roll;
  if (target > board.size) return { target: pos, final: pos, kind: 'bounce' };
  if (board.ladders[target] != null) return { target, final: board.ladders[target], kind: 'ladder' };
  if (board.snakes[target] != null) return { target, final: board.snakes[target], kind: 'snake' };
  return { target, final: target, kind: 'move' };
}

// Expected number of turns to finish from every square (no rerolls), by value iteration.
const cache = new Map();
export function expectedTurns(board) {
  const key = board.size + JSON.stringify(board.ladders) + JSON.stringify(board.snakes);
  if (cache.has(key)) return cache.get(key);
  const n = board.size;
  let E = new Array(n + 1).fill(0);
  for (let iter = 0; iter < 5000; iter++) {
    const next = new Array(n + 1).fill(0);
    let delta = 0;
    for (let s = 0; s < n; s++) {
      let sum = 0;
      for (let r = 1; r <= 6; r++) sum += E[landing(board, s, r).final];
      next[s] = 1 + sum / 6;
      delta = Math.max(delta, Math.abs(next[s] - E[s]));
    }
    E = next;
    if (delta < 1e-9) break;
  }
  cache.set(key, E);
  return E;
}

export function par(board) {
  return expectedTurns(board)[0];
}

// Optimal values with rerolls: V[k][s] = expected turns to finish from s with k rerolls left,
// R[k][s] = expected turns *after* rolling now (before the turn is counted), choosing optimally.
const optCache = new Map();
export function optimalValues(board) {
  const key = board.size + JSON.stringify(board.ladders) + JSON.stringify(board.snakes);
  if (optCache.has(key)) return optCache.get(key);
  const n = board.size;
  const V = [], R = [];
  for (let k = 0; k <= REROLLS; k++) {
    let v = new Array(n + 1).fill(0);
    let rk = new Array(n + 1).fill(0);
    for (let iter = 0; iter < 5000; iter++) {
      const nv = new Array(n + 1).fill(0);
      const nr = new Array(n + 1).fill(0);
      let delta = 0;
      for (let s = 0; s < n; s++) {
        let sum = 0;
        for (let r = 1; r <= 6; r++) {
          const keep = v[landing(board, s, r).final];
          sum += k > 0 ? Math.min(keep, R[k - 1][s]) : keep;
        }
        nr[s] = sum / 6;
        nv[s] = 1 + nr[s];
        delta = Math.max(delta, Math.abs(nv[s] - v[s]));
      }
      v = nv; rk = nr;
      if (delta < 1e-9) break;
    }
    V.push(v); R.push(rk);
  }
  const res = { V, R };
  optCache.set(key, res);
  return res;
}

// Should the AI throw again instead of accepting `roll`?
export function aiShouldReroll(level, board, pos, roll, rerollsLeft, rng = Math.random) {
  if (rerollsLeft <= 0) return false;
  const land = landing(board, pos, roll);
  if (level === 'easy') return rng() < 0.3;
  if (level === 'medium') return land.kind === 'snake';
  // hard: exact optimum. Keep the roll if moving is at least as good as rolling again with one reroll fewer.
  const { V, R } = optimalValues(board);
  return V[rerollsLeft][land.final] > R[rerollsLeft - 1][pos] + 1e-9;
}

export function computeScore({ won, turns, position, rerollsLeft, board }) {
  if (won) {
    const speed = Math.round(500 * Math.min(1, par(board) / Math.max(1, turns)));
    const bonus = 50 * rerollsLeft;
    return { total: 500 + speed + bonus, parts: { win: 500, speed, bonus } };
  }
  const progress = Math.round(400 * position / board.size);
  return { total: progress, parts: { progress } };
}

export function rollDie(rng = Math.random) {
  return 1 + Math.floor(rng() * 6);
}
