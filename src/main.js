// 浏览器端:输入、界面面板、主循环。画面绘制见 render.js。
import * as G from './game.js';
import * as World from './world.js';
import { NPC_INFO, NPC_IDS, objectsOf, chapterOf, CHAPTERS, TONES, DAY_NAMES, VALUE_NAMES, SECRETS, moodLabel } from './data.js';
import { createRenderer, drawAvatar, drawTitle } from './render.js';

const $ = (id) => document.getElementById(id);
const cv = $('c');
const R = createRenderer(cv);
const ui = {
  hud: $('hud'), season: $('season'), time: $('time'), sun: $('sun'), days: $('days'),
  energy: $('energy'), energyN: $('energy-n'), money: $('money'), fast: $('btn-fast'),
  goal: $('goal'), toasts: $('toasts'), act: $('act'), actT: $('act-t'),
  sheet: $('sheet'), scrim: $('scrim'), title: $('title'), titleBg: $('title-bg'),
};

let s = null;
let panel = null; // 'people' | 'diary' | 'menu' | 'confirm-restart' | null(由游戏状态决定)
let sheetKey = '';
let goalMin = false;
const keys = new Set();
const SEASON = { 1: 'spring', 2: 'summer', 3: 'autumn', 4: 'winter' };
const SEASON_ICON = { 1: '🌸', 2: '☀️', 3: '🍂', 4: '❄️' };
const TONE_HINT = { gentle: '体贴、留余地', frank: '直接说出真话', avoid: '岔开、不表态', hard: '施压、不客气' };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

/* ---------- 设置 ---------- */
const SET_KEY = 'same-roof-settings';
const settings = Object.assign({ fs: 'm', speed: 1 }, (() => { try { return JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e) { return {}; } })());
function applySettings() {
  document.documentElement.classList.remove('fs-s', 'fs-l');
  if (settings.fs !== 'm') document.documentElement.classList.add('fs-' + settings.fs);
  if (s) s.speed = settings.speed;
  try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { /* 忽略 */ }
}
applySettings();

/* ---------- HUD ---------- */
let hudKey = '';
function renderHud() {
  const ch = chapterOf(s);
  const k = [s.chapter, s.day, Math.floor(s.minute), s.energy, s.money, s.fast, goalMin, ch.goal(s)].join('|');
  if (k === hudKey) return;
  hudKey = k;
  ui.season.className = 'chip ' + SEASON[s.chapter];
  ui.season.textContent = `${SEASON_ICON[s.chapter]} ${ch.season} · 第${'一二三四'[s.chapter - 1]}章`;
  const h = s.minute / 60;
  ui.sun.textContent = h < 6 || h >= 19 ? '🌙' : h < 8 ? '🌅' : h < 17 ? '☀️' : '🌇';
  ui.time.textContent = `${DAY_NAMES[s.day]} ${hhmm(s.minute)}`;
  ui.days.innerHTML = Array.from({ length: 7 }, (_, i) => `<i class="${i + 1 < s.day ? 'done' : i + 1 === s.day ? 'now' : ''}"></i>`).join('');
  ui.energy.style.width = `${s.energy}%`;
  ui.energy.classList.toggle('low', s.energy < 30);
  ui.energyN.textContent = s.energy;
  ui.money.textContent = s.money.toLocaleString('zh-CN');
  ui.fast.classList.toggle('on', !!s.fast);
  ui.goal.textContent = ch.goal(s);
  ui.goal.classList.toggle('min', goalMin);
  // 让画面避开 HUD
  const top = ui.hud.offsetHeight;
  ui.goal.style.top = `${top + 2}px`;
  ui.toasts.style.top = `${top + ui.goal.offsetHeight + 10}px`;
  R.view.top = top + (window.innerHeight > window.innerWidth ? ui.goal.offsetHeight + 6 : 0);
}

function renderToasts() {
  const html = s.toasts.map((t) => `<div class="toast${t.t < 0.6 ? ' fade' : ''}">${esc(t.text)}</div>`).join('');
  if (ui.toasts._h !== html) { ui.toasts.innerHTML = html; ui.toasts._h = html; }
}

function renderAct() {
  const t = s.mode === 'play' && !panel ? G.nearest(s) : null;
  if (!t) { ui.act.classList.add('hidden'); ui.act._k = ''; return; }
  const text = t.type === 'npc' ? `与${NPC_INFO[t.id].name}交谈` : t.obj.label(s);
  if (ui.act._k !== text) {
    ui.actT.textContent = text;
    ui.act._k = text;
    ui.act.classList.remove('hidden');
    ui.act.style.animation = 'none';
    void ui.act.offsetWidth;
    ui.act.style.animation = '';
  }
}

/* ---------- 面板 ---------- */
function openSheet(html, cls = '') {
  ui.sheet.className = cls;
  ui.sheet.innerHTML = html;
  ui.scrim.classList.remove('hidden');
  ui.sheet.querySelectorAll('canvas.avatar').forEach((c) => drawAvatar(c, c.dataset.id, s));
}
function closeSheet() {
  ui.sheet.className = 'hidden';
  ui.scrim.classList.add('hidden');
  ui.sheet.innerHTML = '';
}
const head = (title, sub = '', avatar = '', close = true) => `
  <div class="sh-head">${avatar}<h2>${title}${sub ? `<div class="sub">${sub}</div>` : ''}</h2>${close ? '<button class="sh-close" data-act="close" aria-label="关闭">✕</button>' : ''}</div>`;

function meters(id) {
  const r = s.rel[id];
  const tw = Math.round(((r.trust + 3) / 9) * 100);
  const cw = Math.round((r.close / 6) * 100);
  return `<div class="meters"><span class="meter">信任<span class="bar"><i class="${r.trust < 0 ? 'neg' : ''}" style="width:${tw}%"></i></span></span><span class="meter">亲近<span class="bar"><i style="width:${cw}%"></i></span></span>${r.debt > 0 ? '<span>欠人情</span>' : ''}</div>`;
}

function renderSheet() {
  const key = JSON.stringify([panel, s.mode, s.chapter, s.day, s.dlg && [s.dlg.npc, s.dlg.tone, s.dlg.lines.length], s.modal && [s.modal.kind, s.modal.tag, s.modal.title, s.modal.text, s.modal.choices && s.modal.choices.length], panel && s.log.length]);
  if (key === sheetKey) return;
  sheetKey = key;
  if (panel === 'people') return renderPeople();
  if (panel === 'diary') return renderDiary();
  if (panel === 'menu') return renderMenu();
  if (panel === 'confirm-restart') return renderConfirm();
  if (s.mode === 'dialogue') return renderDialogue();
  if (s.mode === 'modal') return renderModal();
  if (s.mode === 'ended') return renderEnding();
  closeSheet();
}

function renderDialogue() {
  const d = s.dlg;
  const info = NPC_INFO[d.npc];
  const msgs = d.lines.map((l, i) => {
    if (typeof l !== 'string') return `<div class="msg you">${esc(l.text)}</div>`;
    return `<div class="msg ${i === 0 ? 'sys' : 'them'}">${esc(l)}</div>`;
  }).join('');
  const tones = Object.entries(TONES).map(([k, v]) => `<button data-tone="${k}" class="${d.tone === k ? 'on' : ''}">${v}</button>`).join('');
  const list = G.dialogueTopics(s);
  const topics = list.length
    ? list.map((t) => `<button data-topic="${t.id}" ${t.done ? 'disabled' : ''}>${esc(t.label)}</button>`).join('')
    : '<div class="empty">现在没什么可聊的。</div>';
  const av = `<canvas class="avatar" data-id="${d.npc}"></canvas>`;
  const sub = `<span class="pill">${esc(moodLabel(s, d.npc))}</span>${meters(d.npc)}`;
  openSheet(`
    ${head(`<span style="color:${info.color}">${info.name}</span>`, sub, av)}
    <div class="sh-body" id="chat"><div class="mood-desc" style="font-size:.8em;color:var(--dim);margin-bottom:10px">${esc(info.desc(s))}</div><div class="chat">${msgs}</div></div>
    <div class="sh-foot">
      <div class="tones" role="radiogroup" aria-label="语气">${tones}</div>
      <div class="tone-hint">${TONE_HINT[d.tone]}</div>
      <div class="topics">${topics}</div>
    </div>`);
  const chat = $('chat');
  chat.scrollTop = chat.scrollHeight;
}

function renderModal() {
  const m = s.modal;
  if (m.kind === 'chapter') {
    const ch = chapterOf(s);
    const secs = m.sections.map((x) => `<div class="card"><b>${esc(x.title)}</b><p>${esc(x.text)}</p></div>`).join('');
    const next = CHAPTERS[s.chapter + 1];
    openSheet(`
      <div class="hero ${SEASON[s.chapter]}"><div class="big">${SEASON_ICON[s.chapter]}</div><h2>${esc(ch.title.replace(/^第.章 · /, ''))}</h2><p>这一周结束了</p></div>
      <div class="sh-body"><div class="cards">${secs}</div></div>
      <div class="sh-foot"><button class="choice primary" data-choice="next">进入下一章<small>${esc(next.title)}</small></button></div>`, 'center full');
    return;
  }
  const isIntro = m.kind === 'info' && CHAPTERS.some((c) => c && c.title === m.title);
  const choices = m.choices.map((c, i) => `<button class="choice${m.kind === 'info' || (choicesPrimary(m) && i === 0) ? ' primary' : ''}" data-choice="${c.id}">${esc(c.label)}${c.desc ? `<small>${esc(c.desc)}</small>` : ''}</button>`).join('');
  const paras = String(m.text).split(/\n\n+/).map((p) => `<p class="prose">${esc(p)}</p>`).join('');
  if (isIntro) {
    openSheet(`
      <div class="hero ${SEASON[s.chapter]}"><div class="big">${SEASON_ICON[s.chapter]}</div><h2>${esc(m.title.replace(/^第.章 · /, ''))}</h2><p>${esc(m.title.match(/^第.章/)[0])}</p></div>
      <div class="sh-body">${paras}</div>
      <div class="sh-foot"><button class="choice primary" data-choice="ok">开始这一周</button></div>`, 'center full');
    return;
  }
  openSheet(`${head(esc(m.title), '', '', false)}<div class="sh-body">${paras}</div><div class="sh-foot">${choices}</div>`, 'center');
}
const choicesPrimary = () => false;

function valueBars(v) {
  const max = Math.max(6, ...Object.values(v).map(Math.abs));
  return `<div class="values">${Object.entries(v).map(([k, n]) => `<span>${VALUE_NAMES[k]}</span><span class="bar"><i class="${n < 0 ? 'neg' : ''}" style="width:${Math.round((Math.abs(n) / max) * 100)}%"></i></span><em style="font-style:normal;font-variant-numeric:tabular-nums">${n > 0 ? '+' : ''}${n}</em>`).join('')}</div>`;
}

function renderEnding() {
  const e = s.ending;
  const secs = e.sections.map((x) => `<div class="card"><b>${esc(x.title)}</b><p>${esc(x.text)}</p></div>`).join('');
  const chapters = s.summaries.map((sm) => `<details><summary>${esc(sm.title)}</summary><div class="cards">${sm.sections.map((x) => `<div class="card"><b>${esc(x.title)}</b><p>${esc(x.text)}</p></div>`).join('')}</div></details>`).join('');
  openSheet(`
    <div class="hero winter"><div class="big">🏠</div><h2>${esc(e.title.replace(/^这一年 · /, ''))}</h2><p>这一年结束了</p></div>
    <div class="sh-body">
      <div class="cards">${secs}</div>
      <div class="card" style="margin-top:10px"><b>这一年的你</b>${valueBars(e.values)}</div>
      ${chapters}
      <details><summary>这一年你做过的事</summary>${diaryHtml()}</details>
    </div>
    <div class="sh-foot"><button class="choice primary" data-act="restart">再来一年<small>换一种活法,邻居们会不一样</small></button></div>`, 'center full');
}

function renderPeople() {
  const ids = NPC_IDS.filter((id) => s.flags['met_' + id] || s.rel[id].close > 0 || s.rel[id].trust !== 0);
  const list = ids.length ? ids.map((id) => {
    const info = NPC_INFO[id];
    const secrets = s.knows.player.filter((k) => SECRETS[k] && SECRETS[k].subject === id).map((k) => SECRETS[k].title);
    const where = G.npcLoc(s, id);
    const loc = where === 'out' ? '不在楼里' : World.LOCS[where].name;
    return `<div class="person"><canvas class="avatar" data-id="${id}"></canvas><div class="info">
      <div class="name" style="color:${info.color}">${info.name}<span class="pill">${esc(moodLabel(s, id))}</span><span class="pill">📍 ${loc}</span></div>
      <div class="desc">${esc(info.desc(s))}</div>${meters(id)}
      ${secrets.length ? `<div class="secret">🔒 你知道:${secrets.map(esc).join('、')}</div>` : ''}</div></div>`;
  }).join('') : '<div class="empty">你还没和谁好好说过话。走过去点一下他们吧。</div>';
  openSheet(`${head('人物', '你认识的人,以及你们现在的关系')}<div class="sh-body"><div class="people">${list}</div></div>`, 'center full');
}

function diaryHtml() {
  if (!s.log.length) return '<div class="empty">还没有记录。</div>';
  let html = '';
  let last = '';
  for (const e of s.log) {
    const ch = e.chapter || 1;
    const k = `${ch}`;
    if (k !== last) { html += `<h3>${SEASON_ICON[ch]} ${esc(CHAPTERS[ch].title)}</h3>`; last = k; }
    html += `<div class="entry"><time>${DAY_NAMES[e.day]} ${hhmm(e.minute)}</time><span>${esc(e.text)}</span></div>`;
  }
  return `<div class="diary">${html}</div>`;
}
function renderDiary() {
  openSheet(`${head('日记', '只记录你做了什么,不评判')}<div class="sh-body" id="diary">${diaryHtml()}</div>`, 'center full');
  const d = $('diary');
  d.scrollTop = d.scrollHeight;
}

function renderMenu() {
  const seg = (name, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${name}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  openSheet(`${head('菜单', '游戏已暂停')}
    <div class="sh-body"><div class="menu">
      <div class="row"><span>时间流速</span>${seg('speed', [[0.5, '慢'], [1, '正常'], [2, '快']], settings.speed)}</div>
      <div class="row"><span>文字大小</span>${seg('fs', [['s', '小'], ['m', '中'], ['l', '大']], settings.fs)}</div>
      <div class="card"><b>怎么玩</b><ul class="help-list">
        <li>点地面走过去,点人物交谈,点 <span style="color:var(--gold)">黄色气泡</span> 互动;键盘用 WASD 移动、E 交互。</li>
        <li>交谈时先选语气,再选话题。同一个话题一天只能聊一次。</li>
        <li>人物头上有 💬 表示今天还有话可聊。</li>
        <li>工作、交谈都耗精力;睡觉(20:00 后)和吃饭能恢复。</li>
        <li>门上有 🔒 表示主人不在。向周姨借钥匙可以进去,后果自负。</li>
        <li>每章一周,周日晚上结束。你的选择会带到下一章。</li>
      </ul></div>
      <div class="btnrow"><button data-act="close">继续游戏</button><button data-act="title">回到标题</button><button data-act="ask-restart" class="danger">重新开始</button></div>
      <p class="help dim" style="text-align:center">每天早上自动存档 · 第 ${s.chapter} 章 第 ${s.day} 天</p>
    </div></div>`, 'center');
}

function renderConfirm() {
  openSheet(`${head('重新开始?', '', '', false)}<div class="sh-body"><p class="prose">当前进度会被清除,无法恢复。</p></div>
    <div class="sh-foot"><button class="choice" data-act="restart">确定,重新开始</button><button class="choice primary" data-act="menu">返回</button></div>`, 'center');
}

/* ---------- 面板交互 ---------- */
ui.sheet.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.tone) G.setTone(s, b.dataset.tone);
  else if (b.dataset.topic) G.say(s, b.dataset.topic);
  else if (b.dataset.choice) G.chooseModal(s, b.dataset.choice);
  else if (b.dataset.set) {
    settings[b.dataset.set] = b.dataset.set === 'speed' ? Number(b.dataset.v) : b.dataset.v;
    applySettings();
    hudKey = '';
  } else {
    const a = b.dataset.act;
    if (a === 'close') closePanel();
    else if (a === 'restart') { try { localStorage.removeItem('same-roof-save-v1'); } catch (e) { /* 忽略 */ } location.reload(); }
    else if (a === 'ask-restart') panel = 'confirm-restart';
    else if (a === 'menu') panel = 'menu';
    else if (a === 'title') { G.save(s); location.reload(); }
  }
  sheetKey = '';
});
ui.scrim.addEventListener('click', () => {
  if (panel) closePanel();
  else if (s && s.mode === 'dialogue') G.endDialogue(s);
  sheetKey = '';
});
function closePanel() {
  if (panel) panel = null;
  else if (s.mode === 'dialogue') G.endDialogue(s);
  sheetKey = '';
}
function togglePanel(p) {
  if (!s || s.mode === 'ended') return;
  if (panel === p) panel = null;
  else if (s.mode === 'play' || s.mode === 'dialogue' || panel) panel = p;
  sheetKey = '';
}
$('btn-people').onclick = () => togglePanel('people');
$('btn-diary').onclick = () => togglePanel('diary');
$('btn-menu').onclick = () => togglePanel('menu');
ui.fast.onclick = () => { if (s) { s.fast = !s.fast; hudKey = ''; } };
ui.goal.onclick = () => { goalMin = !goalMin; hudKey = ''; };
ui.act.onclick = () => { if (s && s.mode === 'play' && !panel) { G.interact(s); pending = null; sheetKey = ''; } };

/* ---------- 点按 / 鼠标 ---------- */
let pending = null; // 走过去后要交互的目标
let press = null;
function worldPoint(ev) {
  const r = cv.getBoundingClientRect();
  return R.toWorld(ev.clientX - r.left, ev.clientY - r.top);
}
function goTo(p) {
  const hit = G.entityAt(s, p.x, p.y);
  if (hit) {
    const near = G.nearest(s);
    if (G.sameTarget(near, hit)) { G.interact(s, hit); pending = null; sheetKey = ''; return; }
    pending = hit;
    const pos = hit.type === 'npc' ? s.npcs[hit.id] : hit.obj;
    s.player.path = G.planPlayerPath(s, pos.x, pos.y + (hit.type === 'npc' ? 14 : 4));
    return;
  }
  pending = null;
  s.player.path = G.planPlayerPath(s, p.x, p.y);
}
cv.addEventListener('pointerdown', (ev) => {
  if (!s || s.mode !== 'play' || panel) return;
  ev.preventDefault();
  try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* 部分浏览器的触摸指针不支持捕获 */ }
  const p = worldPoint(ev);
  press = { id: ev.pointerId, t: performance.now(), last: 0 };
  goTo(p);
});
cv.addEventListener('pointermove', (ev) => {
  if (!press || press.id !== ev.pointerId || !s || s.mode !== 'play') return;
  const now = performance.now();
  if (now - press.t < 180 || now - press.last < 120) return;
  press.last = now;
  pending = null;
  const p = worldPoint(ev);
  if (World.locationOf(p.x, p.y)) s.player.path = G.planPlayerPath(s, p.x, p.y);
});
const endPress = (ev) => { if (press && press.id === ev.pointerId) press = null; };
cv.addEventListener('pointerup', endPress);
cv.addEventListener('pointercancel', endPress);
cv.addEventListener('contextmenu', (ev) => ev.preventDefault());

/* ---------- 键盘 ---------- */
addEventListener('keydown', (ev) => {
  if (!s || !ui.title.classList.contains('hidden')) return;
  const k = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  if (k === 'escape') {
    if (panel) closePanel();
    else if (s.mode === 'dialogue') G.endDialogue(s);
    else if (s.mode === 'play') panel = 'menu';
  } else if (k === 'e' || k === 'enter' || k === ' ') {
    if (s.mode === 'play' && !panel) G.interact(s);
    else if (s.mode === 'modal' && !panel && s.modal.choices && s.modal.choices.length === 1) G.chooseModal(s, s.modal.choices[0].id);
  } else if (k === 'j') togglePanel('diary');
  else if (k === 'p') togglePanel('people');
  else if (k === 't') { s.fast = !s.fast; hudKey = ''; }
  else if (s.mode === 'dialogue' && !panel && /^[1-9]$/.test(k)) {
    const list = G.dialogueTopics(s).filter((t) => !t.done);
    const t = list[Number(k) - 1];
    if (t) G.say(s, t.id);
  } else keys.add(k);
  sheetKey = '';
});
addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

/* ---------- 主循环 ---------- */
let last = performance.now();
let pendingCheck = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (!ui.title.classList.contains('hidden')) {
    drawTitle(ui.titleBg, t);
  } else if (s) {
    if (!panel) {
      const dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
      const dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
      if (dx || dy) { s.player.path = []; pending = null; G.movePlayer(s, dx, dy, dt); }
      else G.walkPath(s, dt);
      if (pending && s.mode === 'play') {
        if (G.sameTarget(G.nearest(s), pending)) { G.interact(s, pending); pending = null; sheetKey = ''; }
        else if (pending.type === 'npc' && (pendingCheck += dt) > 0.4) {
          pendingCheck = 0;
          const n = s.npcs[pending.id];
          if (!n.visible) pending = null;
          else s.player.path = G.planPlayerPath(s, n.x, n.y + 14);
        } else if (!s.player.path.length && !G.sameTarget(G.nearest(s), pending)) pending = null;
      }
      G.tick(s, dt);
    }
    renderHud();
    R.frame(s, { isLocked: G.isLocked, nearest: G.nearest, objects: objectsOf, fresh: G.hasFreshTopic }, dt, t);
    renderToasts();
    renderAct();
    renderSheet();
  }
  requestAnimationFrame(frame);
}

function onResize() { R.resize(); hudKey = ''; if (s) R.snap(s); }
addEventListener('resize', onResize);
addEventListener('orientationchange', () => setTimeout(onResize, 200));

function start(state) {
  s = state;
  s.player.path = [];
  s.speed = settings.speed;
  window.__game = s; // 便于调试与自动化测试
  window.__G = G;
  window.__R = R;
  ui.title.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  ui.goal.classList.remove('hidden');
  R.resize();
  hudKey = '';
  renderHud();
  R.snap(s);
  sheetKey = '';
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
