// Simulation tests for the game logic (no browser, no Firebase).
// Run: node tests/simulate.mjs
// Checks every board: layout is valid, every game finishes, scores stay in range,
// and the hard AI beats the easy AI more than half the time.
import { getBoard, LEVELS } from '../public/js/boards.js';
import { landing, aiShouldReroll, computeScore, rollDie, par, REROLLS, MAX_SCORE } from '../public/js/game.js';

const GAMES = 2000;
let failed = false;
const fail = (msg) => { console.error('FAIL', msg); failed = true; };

function play(board, levelA, levelB) {
  const pos = [0, 0], rr = [REROLLS, REROLLS], turns = [0, 0], lvl = [levelA, levelB];
  for (let t = 0; t < 5000; t++) {
    const p = t % 2;
    turns[p]++;
    let roll = rollDie();
    while (lvl[p] && aiShouldReroll(lvl[p], board, pos[p], roll, rr[p])) { rr[p]--; roll = rollDie(); }
    pos[p] = landing(board, pos[p], roll).final;
    if (pos[p] === board.size) return { winner: p, turns, pos, rr };
  }
  return null;
}

for (const size of [100, 20]) {
  for (const level of LEVELS) {
    const b = getBoard(size, level);
    const name = `board ${size} / ${level}`;

    for (const [a, c] of Object.entries(b.ladders)) if (!(+a < c && c <= size)) fail(`${name}: bad ladder ${a}->${c}`);
    for (const [a, c] of Object.entries(b.snakes)) if (!(+a > c && +a < size)) fail(`${name}: bad snake ${a}->${c}`);
    const starts = [...Object.keys(b.ladders), ...Object.keys(b.snakes)];
    if (new Set(starts).size !== starts.length) fail(`${name}: a square starts both a snake and a ladder`);

    let hardWins = 0, minScore = Infinity, maxScore = -Infinity;
    for (let i = 0; i < GAMES; i++) {
      const hardFirst = i % 2 === 0;
      const r = play(b, hardFirst ? 'hard' : 'easy', hardFirst ? 'easy' : 'hard');
      if (!r) { fail(`${name}: a game did not finish`); break; }
      if (r.winner === (hardFirst ? 0 : 1)) hardWins++;
      for (const p of [0, 1]) {
        const s = computeScore({ won: p === r.winner, turns: r.turns[p], position: r.pos[p], rerollsLeft: r.rr[p], board: b }).total;
        if (!Number.isInteger(s) || s < 0 || s > MAX_SCORE) fail(`${name}: score out of range: ${s}`);
        minScore = Math.min(minScore, s); maxScore = Math.max(maxScore, s);
      }
    }
    const rate = hardWins / GAMES;
    if (rate <= 0.5) fail(`${name}: hard AI won only ${(rate * 100).toFixed(0)}% vs easy AI`);
    console.log(`ok  ${name.padEnd(18)} par ${par(b).toFixed(1).padStart(5)} | hard beats easy ${(rate * 100).toFixed(0)}% | scores ${minScore}-${maxScore}`);
  }
}

if (failed) process.exit(1);
console.log('All simulation checks passed.');
