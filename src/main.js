// 浏览器端:渲染、输入、界面。
import * as G from './game.js';
import * as World from './world.js';
import { NPC_INFO, NPC_IDS, objectsOf, chapterOf, TONES, DAY_NAMES, VALUE_NAMES, moodLabel } from './data.js';

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const $ = (id) => document.getElementById(id);
const hud = $('hud');
const promptEl = $('prompt');
const toastsEl = $('toasts');
const panel = $('panel');
const title = $('title');

let s = null;
const keys = new Set();

/* ---------- 家具(纯装饰) ---------- */
const FURN = [
  ['home', 56, 56, 48, 54, '#4a5568'], ['home', 150, 62, 80, 34, '#6b5a45'], ['home', 40, 150, 70, 50, '#3f4a5a'],
  ['lin', 316, 130, 70, 36, '#6b5a45'], ['lin', 384, 62, 56, 34, '#4d5666'], ['lin', 264, 56, 40, 60, '#5a4a52'],
  ['chen', 604, 60, 80, 40, '#6b5a45'], ['chen', 490, 56, 40, 60, '#4a5a52'], ['chen', 520, 140, 60, 40, '#5a4f45'],
  ['zhou', 800, 56, 90, 30, '#6b5a45'], ['zhou', 720, 70, 50, 36, '#5a4a40'], ['zhou', 720, 140, 60, 50, '#4a4a56'],
  ['kitchen', 60, 355, 90, 36, '#555c66'], ['kitchen', 200, 400, 130, 50, '#6b5a45'], ['kitchen', 400, 340, 60, 100, '#4a4f58'],
  ['stair', 500, 350, 150, 22, '#4a4f58'], ['stair', 520, 380, 130, 22, '#4a4f58'], ['stair', 540, 410, 110, 22, '#4a4f58'],
  ['stair', 870, 400, 36, 40, '#3a4a6a'],
];
const FLOOR = { home: '#2a2f3a', lin: '#32282f', chen: '#262f34', zhou: '#33302a', kitchen: '#2c3030', stair: '#2b2c33', hall: '#23252c' };

function draw() {
  ctx.clearRect(0, 0, 960, 540);
  ctx.fillStyle = '#14161b';
  ctx.fillRect(0, 0, 960, 540);
  for (const id of [...World.ROOM_IDS, 'hall']) {
    const L = World.LOCS[id];
    ctx.fillStyle = FLOOR[id];
    ctx.fillRect(L.rect.x, L.rect.y, L.rect.w, L.rect.h);
    ctx.strokeStyle = '#555b69';
    ctx.lineWidth = 3;
    ctx.strokeRect(L.rect.x, L.rect.y, L.rect.w, L.rect.h);
  }
  for (const id of World.ROOM_IDS) {
    const L = World.LOCS[id];
    const locked = G.isLocked(s, id);
    ctx.fillStyle = locked ? '#5a3a3a' : '#3a4a3a';
    ctx.fillRect(L.door.x, L.door.y, L.door.w, L.door.h);
    ctx.fillStyle = FLOOR.hall;
    if (!locked) ctx.fillRect(L.door.x + 2, L.door.y + 2, L.door.w - 4, L.door.h - 4);
    ctx.fillStyle = '#8a92a3';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(L.name + (locked ? ' 🔒' : ''), L.rect.x + 8, L.rect.y + 16);
  }
  for (const [loc, x, y, w, h, c] of FURN) {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  }
  // 可交互物件
  const target = G.nearest(s);
  for (const o of objectsOf(s)) {
    if (o.avail && !o.avail(s)) continue;
    const hot = target && target.type === 'obj' && target.obj === o;
    ctx.beginPath();
    ctx.arc(o.x, o.y, hot ? 8 : 5, 0, Math.PI * 2);
    ctx.fillStyle = hot ? '#ffd76a' : 'rgba(255,215,106,.55)';
    ctx.fill();
  }
  // NPC
  for (const id of NPC_IDS) {
    const n = s.npcs[id];
    if (!n.visible) continue;
    drawPerson(n.x, n.y, NPC_INFO[id].color, NPC_INFO[id].name, target && target.type === 'npc' && target.id === id);
  }
  drawPerson(s.player.x, s.player.y, '#f2f2f2', '你', false, true);
  // 昼夜
  const h = s.minute / 60;
  const dark = h < 6 ? 0.35 : h < 8 ? 0.35 - (h - 6) * 0.17 : h < 17 ? 0 : h < 20 ? (h - 17) * 0.1 : 0.3 + Math.min(0.15, (h - 20) * 0.04);
  if (dark > 0) {
    ctx.fillStyle = `rgba(8,10,28,${dark})`;
    ctx.fillRect(0, 0, 960, 540);
  }
}

function drawPerson(x, y, color, name, hot, me) {
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = hot ? 3 : 1.5;
  ctx.strokeStyle = hot ? '#ffd76a' : me ? '#fff' : '#222';
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name, x, y - 16);
}

/* ---------- HUD ---------- */
function renderHud() {
  const ch = chapterOf(s);
  hud.innerHTML = `<b>${G.clockText(s)}</b>${s.fast ? '  ⏩' : ''}  <span style="color:#9c9">精力 ${s.energy}</span>  <span style="color:#dc9">存款 ${s.money}</span><br><span style="color:#aab">${ch.title.replace(/^第.章 · /, '')}</span><br><span style="color:#aab">${ch.goal(s)}</span>`;
  const t = s.mode === 'play' ? G.nearest(s) : null;
  promptEl.style.display = t ? 'block' : 'none';
  promptEl.textContent = t ? G.promptText(s, t) : '';
  toastsEl.innerHTML = s.toasts.map((x) => `<div class="toast">${x.text}</div>`).join('');
}

/* ---------- 面板 ---------- */
let panelKey = '';
function renderPanel() {
  const key = JSON.stringify([s.mode, s.dlg && [s.dlg.npc, s.dlg.tone, s.dlg.lines.length, s.minute], s.modal && [s.modal.kind, s.modal.text, s.modal.choices && s.modal.choices.length]]);
  if (key === panelKey) return;
  panelKey = key;
  if (s.mode === 'dialogue') return renderDialogue();
  if (s.mode === 'modal') return renderModal();
  if (s.mode === 'ended') return renderEnding();
  panel.classList.add('hidden');
}

function renderDialogue() {
  const d = s.dlg;
  const info = NPC_INFO[d.npc];
  const lines = d.lines.map((l) => (typeof l === 'string' ? `<p>${l}</p>` : `<p class="you">${l.text}</p>`)).join('');
  const tones = Object.entries(TONES).map(([k, v]) => `<button data-tone="${k}" class="${d.tone === k ? 'on' : ''}">${v}</button>`).join('');
  const topics = G.dialogueTopics(s).map((t) => `<button data-topic="${t.id}" ${t.done ? 'disabled' : ''}>${t.label}</button>`).join('');
  panel.innerHTML = `
    <h2 style="color:${info.color}">${info.name} <span class="mood">${moodLabel(s, d.npc)}</span></h2>
    <div class="mood">${info.desc(s)}</div>
    <div class="log" id="dlog">${lines}</div>
    <div class="tones"><span class="mood">语气:</span>${tones}</div>
    <div class="topics">${topics}</div>
    <div class="row"><span class="mood">${G.clockText(s)}</span><button data-act="bye">结束交谈</button></div>`;
  panel.classList.remove('hidden');
  const lg = $('dlog');
  lg.scrollTop = lg.scrollHeight;
}

function renderModal() {
  const m = s.modal;
  if (m.kind === 'diary') {
    const items = s.log.map((e) => `<p><span class="mood">${DAY_NAMES[e.day]} ${String(Math.floor(e.minute / 60)).padStart(2, '0')}:${String(e.minute % 60).padStart(2, '0')}</span> ${e.text}</p>`).join('');
    panel.innerHTML = `<h2>日记</h2><div class="log" style="max-height:360px">${items}</div><div class="row"><span class="mood">日记只记录你做了什么,不评判。</span><button data-act="close">合上</button></div>`;
  } else if (m.kind === 'chapter') {
    const secs = m.sections.map((x) => `<div class="end-sec"><b>${x.title}</b><br>${x.text}</div>`).join('');
    const ch = m.choices.map((c) => `<button class="choice" data-choice="${c.id}">${c.label}</button>`).join('');
    panel.innerHTML = `<h2>${m.title}</h2>${secs}${ch}`;
  } else {
    const ch = m.choices.map((c) => `<button class="choice" data-choice="${c.id}">${c.label}${c.desc ? `<small>${c.desc}</small>` : ''}</button>`).join('');
    panel.innerHTML = `<h2>${m.title}</h2><p>${m.text.replace(/\n/g, '<br>')}</p>${ch}`;
  }
  panel.classList.remove('hidden');
}

function renderEnding() {
  const e = s.ending;
  const secs = e.sections.map((x) => `<div class="end-sec"><b>${x.title}</b><br>${x.text}</div>`).join('');
  const vals = Object.entries(e.values).map(([k, v]) => `${VALUE_NAMES[k]} ${v}`).join(' · ');
  panel.innerHTML = `<h2>${e.title}</h2>${secs}<div class="end-sec"><b>这一年你做过的事</b><div class="log" style="max-height:150px">${s.log.map((e) => `<p><span class="mood">${e.text}</span></p>`).join('')}</div></div><div class="mood">这一周的你:${vals}</div><div class="row"><span class="mood">没有标准答案。换一种活法再来一年,邻居们会不一样。</span><button data-act="restart">再来一年</button></div>`;
  panel.classList.remove('hidden');
}

panel.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.tone) G.setTone(s, b.dataset.tone);
  else if (b.dataset.topic) G.say(s, b.dataset.topic);
  else if (b.dataset.choice) G.chooseModal(s, b.dataset.choice);
  else if (b.dataset.act === 'bye') G.endDialogue(s);
  else if (b.dataset.act === 'close') closeDiary();
  else if (b.dataset.act === 'restart') location.reload();
  panelKey = '';
});

function closeDiary() {
  if (s.modal && s.modal.kind === 'diary') {
    s.modal = null;
    s.mode = 'play';
  }
}

/* ---------- 输入 ---------- */
addEventListener('keydown', (ev) => {
  if (!s || !title.classList.contains('hidden')) return;
  const k = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  if (k === 'e' || k === 'enter') {
    if (s.mode === 'play') G.interact(s);
  } else if (k === 'j') {
    if (s.mode === 'play') { s.mode = 'modal'; s.modal = { kind: 'diary' }; }
    else closeDiary();
  } else if (k === 't') {
    s.fast = !s.fast;
  } else if (k === 'escape') {
    if (s.mode === 'dialogue') G.endDialogue(s);
    else closeDiary();
  } else keys.add(k);
  panelKey = '';
});
addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

/* ---------- 主循环 ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (s) {
    const dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    const dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    G.movePlayer(s, dx, dy, dt);
    G.tick(s, dt);
    draw();
    renderHud();
    renderPanel();
  }
  requestAnimationFrame(frame);
}

function start(state) {
  s = state;
  window.__game = s; // 便于调试与自动化测试
  window.__G = G;
  title.classList.add('hidden');
  panelKey = '';
}
$('btn-new').onclick = () => {
  const g = G.newGame();
  const sel = document.querySelector('input[name="pron"]:checked');
  g.flags.jiang_pron = sel ? sel.value : '她';
  G.showIntro(g);
  start(g);
};
$('btn-continue').onclick = () => start(G.load() || G.newGame());
if (G.hasSave()) $('btn-continue').classList.remove('hidden');
requestAnimationFrame(frame);
