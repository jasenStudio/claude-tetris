'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#b0bec5', // N - gray (tuerca)
  '#ff5252', // B - red (bomba, power-up)
];

const NUT = 8;
const BOMB = 9;
const BOMB_EVERY = 5;  // una bomba cada N líneas
const BOMB_SCORE = 10; // puntos por bloque destruido (× nivel)

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // N (tuerca)
  [[9]],                                       // B (bomba, solo por power-up)
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const MAX_START_LEVEL = 10;
const RECORDS_KEY = 'tetris-records';
const MAX_RECORDS = 5;

// Cada skin: paleta (mismos índices que PIECES) y función que dibuja un bloque en (px, py).
// El aspecto del resto de la página va en style.css bajo [data-skin="..."].
const SKINS = {
  retro:  { colors: COLORS, draw: drawRetroBlock },
  neon: {
    colors: [null, '#00f0ff', '#faff00', '#d400ff', '#39ff14', '#ff073a', '#2979ff', '#ff9100', '#e0f7fa', '#ff1744'],
    draw: drawNeonBlock,
  },
  pastel: {
    colors: [null, '#a8e6ef', '#fff1a8', '#d9b8f3', '#bfe8bf', '#f7b7b7', '#b9d3fb', '#ffd3a8', '#cfd8dc', '#ff9aa2'],
    draw: drawPastelBlock,
  },
  pixel: {
    colors: [null, '#29adff', '#ffcc27', '#9b59b6', '#00b543', '#e6394a', '#4a6fe3', '#f77f00', '#8d99a6', '#ff004d'],
    draw: drawPixelBlock,
  },
};

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggle = document.getElementById('theme-toggle');
const pauseMenu = document.getElementById('pause-menu');
const pauseMain = document.getElementById('pause-main');
const pauseControls = document.getElementById('pause-controls');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const controlsBtn = document.getElementById('controls-btn');
const backBtn = document.getElementById('back-btn');
const startLevelSelect = document.getElementById('start-level');
const recordForm = document.getElementById('record-form');
const recordMsg = document.getElementById('record-msg');
const nameInput = document.getElementById('player-name');
const recordsEl = document.getElementById('records');
const recordsBody = document.getElementById('records-body');
const bestComboEl = document.getElementById('best-combo');
const maxLinesEl = document.getElementById('max-lines');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const skinSelect = document.getElementById('skin-select');

let gridColor = '#22222e';
let skin = SKINS.retro;

// Vuelve a leer las variables CSS y redibuja (también en pausa / game over)
function refreshCanvas() {
  gridColor = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || gridColor;
  if (board && current) {
    draw();
    drawNext();
  }
}

function applySkin(name) {
  const key = Object.hasOwn(SKINS, name) ? name : 'retro';
  skin = SKINS[key];
  document.documentElement.dataset.skin = key;
  skinSelect.value = key;
  themeToggle.disabled = key === 'neon'; // neon siempre usa fondo negro
  try { localStorage.setItem('skin', key); } catch (e) {}
  refreshCanvas();
}

function loadSkin() {
  let saved = null;
  try { saved = localStorage.getItem('skin'); } catch (e) {}
  applySkin(saved);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', String(theme === 'light'));
  try { localStorage.setItem('theme', theme); } catch (e) {}
  refreshCanvas();
}

function loadTheme() {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) {}
  applyTheme(saved === 'light' ? 'light' : 'dark');
}

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, bombsGiven, startLevel, combo;
let ignoreRepeat = false; // descarta teclas que siguen pulsadas al cerrar el menú
let pendingScore = null; // puntuación que entra en el top y aún no tiene nombre
let savedEntry = null;   // récord recién guardado, para resaltarlo

/* ---- Records (localStorage) ---- */
let memoryRecords = { top: [], bestCombo: 0, maxLines: 0 }; // respaldo si no hay localStorage

function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY)) || {};
    const top = Array.isArray(data.top) ? data.top : [];
    memoryRecords = {
      top: top.filter(e => e && typeof e.name === 'string' && Number.isFinite(e.score)).slice(0, MAX_RECORDS),
      bestCombo: Number(data.bestCombo) || 0,
      maxLines: Number(data.maxLines) || 0,
    };
  } catch (e) {}
  return memoryRecords;
}

function saveRecords(records) {
  memoryRecords = records;
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (e) {}
}

// Posición (0-4) que ocuparía la puntuación, o -1 si no entra. En empate gana la más antigua.
function recordRank(top, value) {
  if (value <= 0) return -1;
  const i = top.findIndex(e => value > e.score);
  const rank = i === -1 ? top.length : i;
  return rank < MAX_RECORDS ? rank : -1;
}

function updateStats() {
  const records = loadRecords();
  if (combo <= records.bestCombo && lines <= records.maxLines) return;
  records.bestCombo = Math.max(records.bestCombo, combo);
  records.maxLines = Math.max(records.maxLines, lines);
  saveRecords(records);
}

function renderRecords() {
  const records = loadRecords();
  const rows = records.top.map(e => ({
    ...e,
    highlight: !!savedEntry && e.name === savedEntry.name && e.score === savedEntry.score && e.date === savedEntry.date,
  }));
  if (pendingScore !== null) {
    const rank = recordRank(records.top, pendingScore);
    if (rank !== -1) {
      rows.splice(rank, 0, { name: nameInput.value.trim() || '???', score: pendingScore, highlight: true });
      recordMsg.textContent = `¡Entras en el top ${MAX_RECORDS}! Puesto ${rank + 1}`;
    }
  }
  recordsBody.replaceChildren();
  for (let i = 0; i < MAX_RECORDS; i++) {
    const entry = rows[i];
    const tr = document.createElement('tr');
    if (entry && entry.highlight) tr.className = 'highlight';
    for (const text of [i + 1, entry ? entry.name : '---', entry ? entry.score.toLocaleString() : '-']) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
    }
    recordsBody.appendChild(tr);
  }
  bestComboEl.textContent = records.bestCombo;
  maxLinesEl.textContent = records.maxLines;
}

function commitPending() {
  if (pendingScore === null) return;
  const records = loadRecords();
  const rank = recordRank(records.top, pendingScore);
  if (rank !== -1) {
    savedEntry = { name: nameInput.value.trim() || 'Anónimo', score: pendingScore, date: Date.now() };
    records.top.splice(rank, 0, savedEntry);
    records.top.length = Math.min(records.top.length, MAX_RECORDS);
    saveRecords(records);
  }
  pendingScore = null;
  recordForm.classList.add('hidden');
}

function resetRecords() {
  if (!confirm('¿Borrar todos los records?')) return;
  savedEntry = null;
  saveRecords({ top: [], bestCombo: 0, maxLines: 0 });
  renderRecords();
}

function showRecords() {
  recordsEl.classList.remove('hidden');
  renderRecords();
}

function showStartScreen() {
  gameOver = true; // ignora teclas de juego hasta pulsar Jugar
  overlayTitle.textContent = 'TETRIS';
  overlayScore.textContent = '';
  restartBtn.textContent = 'Jugar';
  showRecords();
  overlay.classList.remove('hidden');
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece(forcedType) {
  const type = forcedType || Math.floor(Math.random() * NUT) + 1; // la bomba no sale al azar
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function speedFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = speedFor(level);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

// Destruye el área 3×3 centrada en (cx, cy)
function explode(cx, cy) {
  let destroyed = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue;
      if (board[y][x]) {
        board[y][x] = 0;
        destroyed++;
      }
    }
  }
  score += destroyed * BOMB_SCORE * level;
  updateHUD();
}

function lockPiece() {
  if (current.type === BOMB) {
    explode(current.x, current.y);
  } else {
    merge();
    const before = lines;
    clearLines();
    combo = lines > before ? combo + 1 : 0; // piezas seguidas que limpian líneas
    updateStats();
  }
  spawn();
}

function spawn() {
  current = next;
  if (Math.floor(lines / BOMB_EVERY) > bombsGiven) {
    bombsGiven++;
    next = randomPiece(BOMB);
  } else {
    next = randomPiece();
  }
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.save();
  context.globalAlpha = alpha ?? 1;
  skin.draw(context, x * size, y * size, size, skin.colors[colorIndex]);
  context.restore();
}

function drawRetroBlock(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

// Tubo de neón: relleno tenue y borde brillante con glow
function drawNeonBlock(context, px, py, size, color) {
  const alpha = context.globalAlpha < 1 ? 0.45 : 1; // el ghost a 0.2 casi no se ve sobre negro
  context.fillStyle = color;
  context.globalAlpha = alpha * 0.25;
  context.fillRect(px + 3, py + 3, size - 6, size - 6);
  context.globalAlpha = alpha;
  context.shadowColor = color;
  context.shadowBlur = 12;
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.strokeRect(px + 3, py + 3, size - 6, size - 6);
}

// Rectángulo redondeado con arcTo (sin depender de roundRect)
function roundedPath(context, x, y, w, h, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.closePath();
}

function drawPastelBlock(context, px, py, size, color) {
  context.fillStyle = color;
  roundedPath(context, px + 1.5, py + 1.5, size - 3, size - 3, size * 0.28);
  context.fill();
  context.fillStyle = 'rgba(255,255,255,0.45)';
  roundedPath(context, px + 5, py + 4, size - 10, size * 0.2, size * 0.1);
  context.fill();
}

// Textura sobre una rejilla de 10×10 "píxeles"
function drawPixelBlock(context, px, py, size, color) {
  const u = size / 10;
  const rect = (x, y, w, h) => context.fillRect(px + x * u, py + y * u, w * u, h * u);
  context.fillStyle = color;
  rect(0, 0, 10, 10);
  context.fillStyle = 'rgba(255,255,255,0.4)'; // bisel claro
  rect(0, 0, 10, 1);
  rect(0, 1, 1, 9);
  context.fillStyle = 'rgba(0,0,0,0.4)'; // bisel oscuro
  rect(1, 9, 9, 1);
  rect(9, 1, 1, 8);
  context.fillStyle = 'rgba(0,0,0,0.18)'; // tramado
  for (let y = 2; y < 8; y++)
    for (let x = 2; x < 8; x++)
      if ((x + y) % 2 === 0 && (x > 3 || y > 3)) rect(x, y, 1, 1);
  context.fillStyle = 'rgba(255,255,255,0.6)'; // brillo
  rect(2, 2, 2, 1);
  rect(2, 3, 1, 1);
}

// Círculo decorativo en el hueco de la tuerca (la celda sigue vacía en la lógica)
function drawNutHole(context, x, y, size, alpha) {
  context.globalAlpha = alpha ?? 1;
  context.beginPath();
  context.arc(x * size + size / 2, y * size + size / 2, size * 0.3, 0, Math.PI * 2);
  context.fillStyle = 'rgba(0,0,0,0.25)';
  context.fill();
  context.strokeStyle = '#546e7a';
  context.lineWidth = 2;
  context.stroke();
  context.globalAlpha = 1;
}

// Marca de bomba: círculo oscuro con mecha y chispa
function drawBombMark(context, x, y, size, alpha) {
  const cx = x * size + size / 2, cy = y * size + size / 2;
  context.globalAlpha = alpha ?? 1;
  context.beginPath();
  context.arc(cx, cy + 1, size * 0.28, 0, Math.PI * 2);
  context.fillStyle = '#263238';
  context.fill();
  context.beginPath();
  context.moveTo(cx, cy - size * 0.25);
  context.lineTo(cx + size * 0.18, cy - size * 0.4);
  context.strokeStyle = '#ffd54f';
  context.lineWidth = 2;
  context.stroke();
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);
  if (current.type === NUT) drawNutHole(ctx, current.x + 1, gy + 1, BLOCK, 0.2);
  if (current.type === BOMB) {
    // área de explosión 3×3 (recortada al tablero)
    const x0 = Math.max(0, current.x - 1), x1 = Math.min(COLS - 1, current.x + 1);
    const y0 = Math.max(0, gy - 1), y1 = Math.min(ROWS - 1, gy + 1);
    ctx.fillStyle = 'rgba(255,82,82,0.2)';
    ctx.fillRect(x0 * BLOCK, y0 * BLOCK, (x1 - x0 + 1) * BLOCK, (y1 - y0 + 1) * BLOCK);
    drawBombMark(ctx, current.x, gy, BLOCK, 0.4);
  }

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
  if (current.type === NUT) drawNutHole(ctx, current.x + 1, current.y + 1, BLOCK);
  if (current.type === BOMB) drawBombMark(ctx, current.x, current.y, BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
  if (next.type === NUT) drawNutHole(nextCtx, offX + 1, offY + 1, NB);
  if (next.type === BOMB) drawBombMark(nextCtx, offX, offY, NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  restartBtn.textContent = 'Reiniciar';
  const qualifies = recordRank(loadRecords().top, score) !== -1;
  pendingScore = qualifies ? score : null;
  nameInput.value = '';
  recordForm.classList.toggle('hidden', !qualifies);
  showRecords();
  overlay.classList.remove('hidden');
  if (qualifies) nameInput.focus();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    closePauseMenu();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    showControls(false);
    pauseMenu.classList.remove('hidden');
    resumeBtn.focus();
  }
}

function closePauseMenu() {
  pauseMenu.classList.add('hidden');
  if (pauseMenu.contains(document.activeElement)) document.activeElement.blur();
  ignoreRepeat = true;
}

function showControls(show) {
  pauseMain.classList.toggle('hidden', show);
  pauseControls.classList.toggle('hidden', !show);
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
      if (gameOver) return;
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  commitPending(); // no perder el récord si se reinicia sin guardar
  savedEntry = null;
  recordForm.classList.add('hidden');
  combo = 0;
  board = createBoard();
  score = 0;
  lines = 0;
  startLevel = Number(startLevelSelect.value);
  level = startLevel;
  bombsGiven = 0;
  paused = false;
  gameOver = false;
  dropInterval = speedFor(level);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  closePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // el selector con foco no debe capturar las teclas del juego
  if (e.target === skinSelect && e.code !== 'Tab') {
    e.preventDefault();
    skinSelect.blur();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.repeat) return;
    if (e.code === 'Escape' && paused && !pauseControls.classList.contains('hidden')) {
      showControls(false);
      controlsBtn.focus();
    } else {
      togglePause();
    }
    return;
  }
  // con el menú abierto no se procesa el juego (las teclas quedan para el propio menú)
  if (paused || gameOver) return;
  if (ignoreRepeat && e.repeat) { e.preventDefault(); return; }
  ignoreRepeat = false;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);
pauseRestartBtn.addEventListener('click', init);
resumeBtn.addEventListener('click', togglePause);
controlsBtn.addEventListener('click', () => { showControls(true); backBtn.focus(); });
backBtn.addEventListener('click', () => { showControls(false); controlsBtn.focus(); });

themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Space/flechas activen el switch
});

for (let i = 1; i <= MAX_START_LEVEL; i++) startLevelSelect.add(new Option(i, i));

recordForm.addEventListener('submit', e => {
  e.preventDefault();
  commitPending();
  renderRecords();
});

nameInput.addEventListener('input', renderRecords);
// una tecla de juego mantenida al perder no debe escribirse en el nombre
nameInput.addEventListener('keydown', e => {
  if (e.repeat && e.key.length === 1) e.preventDefault();
});

resetRecordsBtn.addEventListener('click', resetRecords);

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // evita que las flechas cambien el skin
});

loadSkin();
loadTheme();
showStartScreen();
