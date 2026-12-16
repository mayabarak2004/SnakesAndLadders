import { LEVELS, LEVEL_INFO, getBoard } from './boards.js';
import { REROLLS, landing, aiShouldReroll, computeScore, rollDie } from './game.js';
import * as fb from './firebase.js';

// ?fast in the URL speeds up all animations (used for automated testing).
const SPEED = new URLSearchParams(location.search).has('fast') ? 0.03 : 1;
const wait = (ms) => new Promise((r) => setTimeout(r, ms * SPEED));
const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const KIND_ICON = { ladder: '🪜', snake: '🐍', bounce: '↩️', move: '' };

const state = {
  nickname: null,
  level: null,
  board: null,
  pos: [0, 0],
  rr: [REROLLS, REROLLS],
  turns: [0, 0],
  roll: null,
  over: false,
};

// ---------- Screens ----------
function show(name) {
  if ((name === 'level' || name === 'history') && !state.nickname) name = 'login';
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  if (name === 'level') renderLevels();
  if (name === 'login') $('nickname').focus();
  if (name === 'history') loadHistory();
  window.scrollTo(0, 0);
}
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go)));

// ---------- Login ----------
fb.getSavedNickname().then((name) => {
  if (name) { state.nickname = name; $('nickname').value = name; }
}).catch(() => {});

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('nickname').value.trim().replace(/\s+/g, ' ');
  const err = $('login-error');
  if (name.length < 2 || name.length > 15) {
    err.textContent = 'הכינוי צריך להיות באורך 2–15 תווים.'; err.hidden = false; return;
  }
  err.hidden = true;
  $('login-btn').disabled = true; $('login-btn').textContent = 'מתחבר…';
  try {
    await fb.login(name);
    state.nickname = name;
    show('level');
  } catch (ex) {
    console.error(ex);
    err.textContent = 'לא הצלחנו להתחבר. בדקו את החיבור לאינטרנט ונסו שוב.'; err.hidden = false;
  } finally {
    $('login-btn').disabled = false; $('login-btn').textContent = 'כניסה';
  }
});

// ---------- Level select ----------
const boardSizeForScreen = () => (window.innerWidth < 700 ? 20 : 100);

function renderLevels() {
  $('hello-name').textContent = state.nickname;
  const wrap = $('levels');
  wrap.innerHTML = '';
  for (const lvl of LEVELS) {
    const b = document.createElement('button');
    b.className = `level-card ${lvl}`;
    b.innerHTML = `<span class="lvl-name">${LEVEL_INFO[lvl].name}</span><span class="lvl-desc">${LEVEL_INFO[lvl].desc}</span>`;
    b.addEventListener('click', () => startGame(lvl));
    wrap.appendChild(b);
  }
  const size = boardSizeForScreen();
  $('board-note').textContent = size === 20
    ? '📱 במסך הזה תשחקו על לוח קטן של 20 משבצות.'
    : '🖥️ במסך הזה תשחקו על לוח מלא של 100 משבצות.';
}
$('history-btn-level').addEventListener('click', () => show('history'));
$('history-btn-end').addEventListener('click', () => show('history'));

// ---------- Board drawing ----------
function cellXY(board, n) {
  const idx = n - 1;
  const rowFromBottom = Math.floor(idx / board.cols);
  let col = idx % board.cols;
  if (rowFromBottom % 2 === 1) col = board.cols - 1 - col;
  return { x: col + 0.5, y: board.rows - 1 - rowFromBottom + 0.5, col, rowFromBottom };
}

function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function drawLadder(svg, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  const nx = -dy / len * 0.17, ny = dx / len * 0.17;
  const g = svgEl('g', { class: 'ladder' });
  for (const s of [-1, 1]) {
    g.appendChild(svgEl('line', { x1: a.x + nx * s, y1: a.y + ny * s, x2: b.x + nx * s, y2: b.y + ny * s, class: 'rail' }));
  }
  const rungs = Math.max(2, Math.round(len / 0.33));
  for (let i = 1; i < rungs; i++) {
    const t = i / rungs, cx = a.x + dx * t, cy = a.y + dy * t;
    g.appendChild(svgEl('line', { x1: cx - nx, y1: cy - ny, x2: cx + nx, y2: cy + ny, class: 'rung' }));
  }
  svg.appendChild(g);
}

const SNAKE_COLORS = ['#6a994e', '#bc4749', '#7b5ea7', '#d68c45', '#3d7ea6'];
function drawSnake(svg, head, tail, i) {
  const dx = tail.x - head.x, dy = tail.y - head.y, len = Math.hypot(dx, dy);
  const nx = -dy / len, ny = dx / len;
  const waves = Math.max(1.5, len / 1.4);
  const pts = [];
  const steps = 40;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const amp = 0.28 * Math.sin(Math.PI * t) + 0.04;
    const off = amp * Math.sin(t * Math.PI * 2 * waves);
    pts.push(`${(head.x + dx * t + nx * off).toFixed(3)},${(head.y + dy * t + ny * off).toFixed(3)}`);
  }
  const d = `M${pts.join(' L')}`;
  const color = SNAKE_COLORS[i % SNAKE_COLORS.length];
  const g = svgEl('g', { class: 'snake' });
  g.appendChild(svgEl('path', { d, class: 'body', stroke: color }));
  g.appendChild(svgEl('path', { d, class: 'stripes' }));
  g.appendChild(svgEl('circle', { cx: head.x, cy: head.y, r: 0.2, fill: color, class: 'head' }));
  for (const s of [-1, 1]) {
    g.appendChild(svgEl('circle', { cx: head.x + nx * 0.08 * s - dx / len * 0.06, cy: head.y + ny * 0.08 * s - dy / len * 0.06, r: 0.05, fill: '#fffdf5' }));
    g.appendChild(svgEl('circle', { cx: head.x + nx * 0.08 * s - dx / len * 0.07, cy: head.y + ny * 0.08 * s - dy / len * 0.07, r: 0.022, fill: '#222' }));
  }
  svg.appendChild(g);
}

function renderBoard(el, board) {
  el.querySelectorAll('.cells, .overlay').forEach((n) => n.remove());
  el.style.setProperty('--cols', board.cols);
  el.style.setProperty('--rows', board.rows);
  el.classList.toggle('small', board.size === 20);

  const cells = document.createElement('div');
  cells.className = 'cells';
  const order = [];
  for (let n = 1; n <= board.size; n++) order.push(n);
  order.sort((a, b) => {
    const A = cellXY(board, a), B = cellXY(board, b);
    return A.y - B.y || A.x - B.x;
  });
  for (const n of order) {
    const { col, rowFromBottom } = cellXY(board, n);
    const c = document.createElement('div');
    c.className = `cell c${(col + rowFromBottom) % 4}`;
    c.dataset.n = n;
    c.innerHTML = `<span>${n === board.size ? '🏁' : n}</span>`;
    cells.appendChild(c);
  }

  const svg = svgEl('svg', { class: 'overlay', viewBox: `0 0 ${board.cols} ${board.rows}`, preserveAspectRatio: 'none' });
  for (const [a, b] of Object.entries(board.ladders)) drawLadder(svg, cellXY(board, +a), cellXY(board, b));
  Object.entries(board.snakes).forEach(([h, t], i) => drawSnake(svg, cellXY(board, +h), cellXY(board, t), i));

  el.prepend(svg);
  el.prepend(cells);
}

function placeToken(who) {
  const p = who === 0 ? state.pos[0] : state.pos[1];
  const el = who === 0 ? $('token-player') : $('token-ai');
  const b = state.board;
  const { x, y } = cellXY(b, Math.max(1, p));
  const shared = state.pos[0] === state.pos[1];
  const shift = shared ? (who === 0 ? -0.18 : 0.18) : 0;
  el.style.left = `${((x + shift) / b.cols) * 100}%`;
  el.style.top = `${(y / b.rows) * 100}%`;
  el.classList.toggle('home', p === 0);
}
const placeTokens = () => { placeToken(0); placeToken(1); };

function highlight(n) {
  document.querySelectorAll('#board .cell.target').forEach((c) => c.classList.remove('target'));
  if (n) document.querySelector(`#board .cell[data-n="${n}"]`)?.classList.add('target');
}

// ---------- Dice ----------
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
function drawDie(v) {
  const die = $('die');
  die.innerHTML = '';
  for (let i = 1; i <= 9; i++) {
    const s = document.createElement('span');
    if (v && PIPS[v].includes(i)) s.className = 'pip';
    die.appendChild(s);
  }
  die.setAttribute('aria-label', v ? `קוביה: ${v}` : 'קוביה');
}
async function animateRoll() {
  const die = $('die');
  die.classList.add('rolling');
  for (let i = 0; i < 8; i++) { drawDie(1 + Math.floor(Math.random() * 6)); await wait(70); }
  const v = rollDie();
  drawDie(v);
  die.classList.remove('rolling');
  return v;
}

// ---------- Game flow ----------
function setStatus(html) { $('status').innerHTML = html; }
function log(html) {
  const li = document.createElement('li');
  li.innerHTML = html;
  $('log').prepend(li);
  while ($('log').children.length > 30) $('log').lastChild.remove();
}
function updatePanel() {
  $('pos-player').textContent = state.pos[0];
  $('pos-ai').textContent = state.pos[1];
  $('rr-player').textContent = state.rr[0];
  $('rr-ai').textContent = state.rr[1];
}
function setTurn(who) {
  $('pl-player').classList.toggle('turn', who === 0);
  $('pl-ai').classList.toggle('turn', who === 1);
}
function showButtons({ roll = false, move = false, reroll = false }) {
  $('roll-btn').hidden = !roll;
  $('move-btn').hidden = !move;
  $('reroll-btn').hidden = !reroll;
  $('reroll-btn').textContent = `🔁 הטל שוב (${state.rr[0]})`;
}

function describe(land, roll, pos) {
  if (land.kind === 'bounce') return `יצא ${roll} – גבוה מדי, צריך בדיוק ${state.board.size - pos}. נשארים במקום.`;
  if (land.kind === 'ladder') return `יצא ${roll} → משבצת ${land.target} 🪜 סולם! עד ${land.final}`;
  if (land.kind === 'snake') return `יצא ${roll} → משבצת ${land.target} 🐍 נחש! יורדים ל-${land.final}`;
  return `יצא ${roll} → משבצת ${land.target}`;
}

function startGame(level) {
  const size = boardSizeForScreen();
  Object.assign(state, {
    level, board: getBoard(size, level), pos: [0, 0], rr: [REROLLS, REROLLS], turns: [0, 0], roll: null, over: false,
  });
  renderBoard($('board'), state.board);
  $('pl-player-name').textContent = state.nickname;
  $('level-tag').textContent = `רמה: ${LEVEL_INFO[level].name} · לוח ${size}`;
  $('log').innerHTML = '';
  drawDie(null);
  updatePanel();
  placeTokens();
  highlight(null);
  show('game');
  playerTurn();
}

function playerTurn() {
  if (state.over) return;
  setTurn(0);
  setStatus('התור שלך! הטילו את הקוביה.');
  showButtons({ roll: true });
}

async function playerRoll(isReroll) {
  showButtons({});
  if (!isReroll) state.turns[0]++;
  else state.rr[0]--;
  updatePanel();
  state.roll = await animateRoll();
  const land = landing(state.board, state.pos[0], state.roll);
  highlight(land.kind === 'bounce' ? null : land.target);
  setStatus(describe(land, state.roll, state.pos[0]) + (state.rr[0] > 0 ? '<br><small>לזוז או להטיל שוב?</small>' : ''));
  if (state.rr[0] > 0) showButtons({ move: true, reroll: true });
  else showButtons({ move: true });
}
$('roll-btn').addEventListener('click', () => playerRoll(false));
$('reroll-btn').addEventListener('click', () => { log(`🙂 ויתרת על ${state.roll} והטלת שוב`); playerRoll(true); });
$('move-btn').addEventListener('click', async () => {
  showButtons({});
  await moveToken(0, state.roll);
  if (!state.over) aiTurn();
});

async function moveToken(who, roll) {
  const land = landing(state.board, state.pos[who], roll);
  const icon = who === 0 ? '🙂' : '🤖';
  const tok = who === 0 ? $('token-player') : $('token-ai');
  if (land.kind !== 'bounce') {
    for (let p = state.pos[who] + 1; p <= land.target; p++) {
      state.pos[who] = p; placeTokens(); await wait(150);
    }
    if (land.final !== land.target) {
      await wait(200);
      tok.classList.add(land.kind === 'ladder' ? 'climb' : 'slide');
      state.pos[who] = land.final; placeTokens(); await wait(700);
      tok.classList.remove('climb', 'slide');
    }
  }
  highlight(null);
  updatePanel();
  log(`${icon} ${roll} → ${land.kind === 'bounce' ? 'נשאר/ה במקום ↩️' : land.target}${land.final !== land.target ? ` ${KIND_ICON[land.kind]} → ${land.final}` : ''}`);
  if (state.pos[who] === state.board.size) await endGame(who === 0);
}

async function aiTurn() {
  if (state.over) return;
  setTurn(1);
  setStatus('🤖 הבינה המלאכותית משחקת…');
  state.turns[1]++;
  await wait(500);
  let roll = await animateRoll();
  for (;;) {
    const land = landing(state.board, state.pos[1], roll);
    highlight(land.kind === 'bounce' ? null : land.target);
    setStatus('🤖 ' + describe(land, roll, state.pos[1]));
    await wait(800);
    if (!aiShouldReroll(state.level, state.board, state.pos[1], roll, state.rr[1])) break;
    state.rr[1]--; updatePanel();
    log(`🤖 ויתר/ה על ${roll} והטיל/ה שוב`);
    setStatus('🤖 הבינה המלאכותית החליטה להטיל שוב!');
    await wait(600);
    roll = await animateRoll();
  }
  await moveToken(1, roll);
  if (!state.over) playerTurn();
}

$('quit-btn').addEventListener('click', () => {
  if (confirm('לצאת מהמשחק? התוצאה לא תישמר.')) { state.over = true; show('level'); }
});

// ---------- Game over ----------
async function endGame(playerWon) {
  state.over = true;
  showButtons({});
  setTurn(-1);
  await wait(400);
  const score = computeScore({
    won: playerWon, turns: state.turns[0], position: state.pos[0], rerollsLeft: state.rr[0], board: state.board,
  });

  $('result-title').textContent = playerWon ? '🎉 ניצחת!' : '🤖 הבינה המלאכותית ניצחה הפעם';
  $('result-title').className = `result ${playerWon ? 'win' : 'lose'}`;
  $('score-total').textContent = score.total;
  const parts = playerWon
    ? [`ניצחון: ${score.parts.win}`, `מהירות (${state.turns[0]} תורות): ${score.parts.speed}`, `הטלות חוזרות שנשמרו: ${score.parts.bonus}`]
    : [`התקדמות עד משבצת ${state.pos[0]} מתוך ${state.board.size}: ${score.parts.progress}`];
  $('score-parts').innerHTML = parts.map((p) => `<li>${p}</li>`).join('');
  $('lb-level').textContent = LEVEL_INFO[state.level].name;
  $('lb-status').hidden = false;
  $('lb-status').textContent = 'שומר את התוצאה…';
  $('lb-table').hidden = true;
  $('my-rank').hidden = true;
  show('end');

  const level = state.level;
  let myId = null;
  try {
    myId = await fb.saveGame({
      nickname: state.nickname, level, boardSize: state.board.size, won: playerWon, score: score.total, turns: state.turns[0],
    });
  } catch (ex) {
    console.error(ex);
  }
  try {
    const [top, rank] = await Promise.all([fb.getTopScores(level), fb.getRank(level, score.total)]);
    renderLeaderboard(top, myId, rank, score.total);
    $('lb-status').hidden = myId != null;
    if (myId == null) $('lb-status').textContent = '⚠️ לא הצלחנו לשמור את התוצאה הפעם.';
  } catch (ex) {
    console.error(ex);
    $('lb-status').textContent = '⚠️ לא הצלחנו לטעון את טבלת השיאים. בדקו את החיבור לאינטרנט.';
  }
}

const boardIcon = (size) => (size === 20 ? '📱 20' : '🖥️ 100');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderLeaderboard(top, myId, rank, myScore) {
  const tbody = $('lb-table').querySelector('tbody');
  const medals = ['🥇', '🥈', '🥉'];
  tbody.innerHTML = top.length
    ? top.map((r, i) => `<tr class="${r.id === myId ? 'me' : ''}"><td>${medals[i] || i + 1}</td><td>${esc(r.nickname)}</td><td>${r.score}</td><td>${boardIcon(r.boardSize)}</td></tr>`).join('')
    : '<tr><td colspan="4">עדיין אין תוצאות ברמה הזו</td></tr>';
  $('lb-table').hidden = false;
  const inTop = top.some((r) => r.id === myId);
  if (!inTop) {
    $('my-rank').innerHTML = `המקום שלך: <b>#${rank}</b> – ${myScore} נק'. ${myId ? 'עוד קצת ותיכנס/י לעשירייה!' : ''}`;
    $('my-rank').hidden = false;
  }
}
$('again-btn').addEventListener('click', () => startGame(state.level));

// ---------- History ----------
async function loadHistory() {
  const st = $('hist-status'), table = $('hist-table');
  st.hidden = false; st.textContent = 'טוען…'; table.hidden = true;
  try {
    const games = await fb.getHistory();
    if (!games.length) { st.textContent = 'עוד לא שיחקת. זה הזמן להתחיל!'; return; }
    table.querySelector('tbody').innerHTML = games.map((g) => {
      const d = g.playedAt?.toDate ? g.playedAt.toDate() : new Date();
      const date = d.toLocaleDateString('he-IL') + ' ' + d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
      return `<tr><td>${date}</td><td>${LEVEL_INFO[g.difficulty]?.name || ''}</td><td>${boardIcon(g.boardSize)}</td><td>${g.won ? '🏆 ניצחון' : 'הפסד'}</td><td>${g.turns}</td><td>${g.score}</td></tr>`;
    }).join('');
    st.hidden = true; table.hidden = false;
  } catch (ex) {
    console.error(ex);
    st.textContent = '⚠️ לא הצלחנו לטעון את ההיסטוריה.';
  }
}

// ---------- Splash decoration ----------
(function splashArt() {
  const el = $('splash-art');
  el.classList.add('board', 'mini');
  el.setAttribute('dir', 'ltr');
  renderBoard(el, getBoard(20, 'easy'));
})();

// Keep tokens correct if the window is resized during a game.
window.addEventListener('resize', () => { if (state.board) placeTokens(); });
