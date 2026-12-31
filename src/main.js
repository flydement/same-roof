// 浏览器端:输入、界面面板、声音、主循环。画面绘制见 render.js。
import * as G from './game.js';
import * as World from './world.js';
import { NPC_INFO, NPC_IDS, objectsOf, chapterOf, CHAPTERS, TONES, DAY_NAMES, VALUE_NAMES, SECRETS, moodLabel } from './data.js';
import { createRenderer, drawAvatar, drawTitle } from './render.js';
import { createAudio } from './audio.js';
import { barkFor } from './barks.js';

const $ = (id) => document.getElementById(id);
const cv = $('c');
const R = createRenderer(cv);
const audio = createAudio();
const ui = {
  hud: $('hud'), season: $('season'), time: $('time'), sun: $('sun'), days: $('days'),
  energy: $('energy'), energyN: $('energy-n'), money: $('money'), fast: $('btn-fast'),
  goal: $('goal'), toasts: $('toasts'), act: $('act'), actT: $('act-t'),
  sheet: $('sheet'), scrim: $('scrim'), title: $('title'), titleBg: $('title-bg'),
  daycard: $('daycard'), hint: $('hint'),
};

let s = null;
let panel = null; // 'people' | 'diary' | 'menu' | 'tasks' | 'confirm-restart' | null(由游戏状态决定)
let sheetKey = '';
const keys = new Set();
const SEASON = { 1: 'spring', 2: 'summer', 3: 'autumn', 4: 'winter' };
const SEASON_ICON = { 1: '🌸', 2: '☀️', 3: '🍂', 4: '❄️' };
const TONE_HINT = { gentle: '体贴、留余地', frank: '直接说出真话', avoid: '岔开、不表态', hard: '施压、不客气' };
const VOICE = { lin: 70, chen: 62, su: 72, zhou: 66, jiang: 68, ma: 74 };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;

/* ---------- 设置 ---------- */
const SET_KEY = 'same-roof-settings';
const settings = Object.assign({ fs: 'm', speed: 1, music: 0.6, sfx: 0.8, typing: 1, tutDone: false }, (() => { try { return JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e) { return {}; } })());
function applySettings() {
  document.documentElement.classList.remove('fs-s', 'fs-l');
  if (settings.fs !== 'm') document.documentElement.classList.add('fs-' + settings.fs);
  if (s) s.speed = settings.speed;
  audio.setVolume('music', settings.music);
  audio.setVolume('sfx', settings.sfx);
  try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { /* 忽略 */ }
}
applySettings();

/* ---------- 目标 ---------- */
const tasksOf = () => (chapterOf(s).tasks ? chapterOf(s).tasks(s) : []);
function nextTask() {
  const t = tasksOf().find((x) => !x.done);
  return t ? t.text : chapterOf(s).goal(s);
}

/* ---------- HUD ---------- */
let hudKey = '';
function renderHud() {
  const ch = chapterOf(s);
  const goal = nextTask();
  const done = tasksOf().filter((x) => x.done).length;
  const total = tasksOf().length;
  const k = [s.chapter, s.day, Math.floor(s.minute), s.energy, s.money, s.fast, goal, done, innerWidth, innerHeight].join('|');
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
  ui.goal.innerHTML = `<span class="goal-n">${done}/${total}</span>${esc(goal)}`;
  const top = ui.hud.offsetHeight;
  ui.goal.style.top = `${top + 2}px`;
  ui.toasts.style.top = `${top + ui.goal.offsetHeight + 10}px`;
  R.view.top = top + (innerHeight > innerWidth ? ui.goal.offsetHeight + 6 : 0);
}

let toastCount = 0;
function renderToasts() {
  if (s.toasts.length > toastCount) audio.play('notify');
  toastCount = s.toasts.length;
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
  tw = null;
  ui.sheet.className = 'hidden';
  ui.scrim.classList.add('hidden');
  ui.sheet.innerHTML = '';
}
const head = (title, sub = '', avatar = '', close = true) => `
  <div class="sh-head">${avatar}<h2>${title}${sub ? `<div class="sub">${sub}</div>` : ''}</h2>${close ? '<button class="sh-close" data-act="close" aria-label="关闭">✕</button>' : ''}</div>`;

function meters(id) {
  const r = s.rel[id];
  const tw2 = Math.round(((r.trust + 3) / 9) * 100);
  const cw = Math.round((r.close / 6) * 100);
  return `<div class="meters"><span class="meter">信任<span class="bar"><i class="${r.trust < 0 ? 'neg' : ''}" style="width:${tw2}%"></i></span></span><span class="meter">亲近<span class="bar"><i style="width:${cw}%"></i></span></span>${r.debt > 0 ? '<span>欠人情</span>' : ''}</div>`;
}

function renderSheet() {
  const key = JSON.stringify([panel, s.mode, s.chapter, s.day, s.dlg && [s.dlg.npc, s.dlg.tone, s.dlg.lines.length], s.modal && [s.modal.kind, s.modal.tag, s.modal.title, s.modal.text, s.modal.choices && s.modal.choices.length], panel && s.log.length, panel === 'tasks' && tasksOf().map((x) => x.done + x.text).join()]);
  if (key === sheetKey) return;
  const prev = sheetKey;
  sheetKey = key;
  if (panel === 'people') return renderPeople();
  if (panel === 'diary') return renderDiary();
  if (panel === 'menu') return renderMenu();
  if (panel === 'tasks') return renderTasks();
  if (panel === 'confirm-restart') return renderConfirm();
  if (s.mode === 'dialogue') return renderDialogue(prev);
  if (s.mode === 'modal') return renderModal();
  if (s.mode === 'ended') return renderEnding();
  closeSheet();
}

/* 打字机效果:只对最新一句台词生效,点一下对话区即可显示全文 */
let tw = null;
let seenLines = { npc: null, n: 0 };
function renderDialogue() {
  const d = s.dlg;
  const info = NPC_INFO[d.npc];
  const fresh = seenLines.npc === d.npc ? d.lines.length > seenLines.n : true;
  let typeIdx = -1;
  if (fresh && settings.typing) for (let i = d.lines.length - 1; i > 0; i--) if (typeof d.lines[i] === 'string') { typeIdx = i; break; }
  if (seenLines.npc === d.npc && typeIdx >= 0 && typeIdx < seenLines.n) typeIdx = -1;
  seenLines = { npc: d.npc, n: d.lines.length };
  const msgs = d.lines.map((l, i) => {
    const after = typeIdx >= 0 && i > typeIdx ? ' later' : '';
    if (l && l.sys) return `<div class="msg note ${l.mood > 0 ? 'up' : l.mood < 0 ? 'down' : ''}${after}">${esc(l.sys)}</div>`;
    if (typeof l !== 'string') return `<div class="msg you">${esc(l.text)}</div>`;
    return `<div class="msg ${i === 0 ? 'sys' : 'them'}${after}" ${i === typeIdx ? 'data-type="1"' : ''}>${i === typeIdx ? '' : esc(l)}</div>`;
  }).join('');
  const tones = Object.entries(TONES).map(([k, v]) => `<button data-tone="${k}" class="${d.tone === k ? 'on' : ''}">${v}</button>`).join('');
  const list = G.dialogueTopics(s);
  const topics = list.length
    ? list.map((t, i) => `<button data-topic="${t.id}" ${t.done ? 'disabled' : ''}>${!touch && !t.done ? `<kbd>${i + 1}</kbd>` : ''}${esc(t.label)}</button>`).join('')
    : '<div class="empty">现在没什么可聊的。</div>';
  const av = `<canvas class="avatar" data-id="${d.npc}"></canvas>`;
  const sub = `<span class="pill">${esc(moodLabel(s, d.npc))}</span>${meters(d.npc)}`;
  openSheet(`
    ${head(`<span style="color:${info.color}">${info.name}</span>`, sub, av)}
    <div class="sh-body" id="chat"><div class="mood-desc">${esc(info.desc(s))}</div><div class="chat">${msgs}</div></div>
    <div class="sh-foot">
      <div class="tones" role="radiogroup" aria-label="语气">${tones}</div>
      <div class="tone-hint">${TONE_HINT[d.tone]}</div>
      <div class="topics">${topics}</div>
    </div>`);
  const chat = $('chat');
  const el = chat.querySelector('[data-type]');
  if (el) {
    tw = { el, full: d.lines[typeIdx], i: 0, acc: 0, voice: VOICE[d.npc] || 68, chat };
    chat.addEventListener('click', finishTyping, { once: true });
  } else tw = null;
  chat.scrollTop = chat.scrollHeight;
}
function stepTyping(dt) {
  if (!tw) return;
  tw.acc += dt * 42;
  const n = Math.min(tw.full.length, Math.floor(tw.acc));
  if (n > tw.i) {
    if (Math.floor(n / 2) > Math.floor(tw.i / 2)) audio.play('blip', tw.voice);
    tw.i = n;
    tw.el.textContent = tw.full.slice(0, n);
    tw.chat.scrollTop = tw.chat.scrollHeight;
  }
  if (tw.i >= tw.full.length) finishTyping();
}
function finishTyping() {
  if (!tw) return;
  tw.el.textContent = tw.full;
  tw.chat.querySelectorAll('.later').forEach((x) => x.classList.remove('later'));
  const note = tw.chat.querySelector('.msg.note:last-child');
  if (note) audio.play(note.classList.contains('up') ? 'good' : note.classList.contains('down') ? 'bad' : 'select');
  tw.chat.scrollTop = tw.chat.scrollHeight;
  tw = null;
}

function renderModal() {
  const m = s.modal;
  if (m.kind === 'chapter') {
    audio.play('chapter');
    const ch = chapterOf(s);
    const secs = m.sections.map((x) => `<div class="card"><b>${esc(x.title)}</b><p>${esc(x.text)}</p></div>`).join('');
    const deltas = (m.deltas || []).map((d) => {
      const diff = d.to - d.from;
      const arrow = diff > 0 ? `<span class="up">↑ ${diff}</span>` : diff < 0 ? `<span class="down">↓ ${-diff}</span>` : '<span class="flat">—</span>';
      return `<div class="delta"><canvas class="avatar sm" data-id="${d.id}"></canvas><span>${NPC_INFO[d.id].name}</span><span class="dim">信任 ${d.from} → ${d.to}</span>${arrow}</div>`;
    }).join('');
    const next = CHAPTERS[s.chapter + 1];
    openSheet(`
      <div class="hero ${SEASON[s.chapter]}"><div class="big">${SEASON_ICON[s.chapter]}</div><h2>${esc(ch.title.replace(/^第.章 · /, ''))}</h2><p>这一周结束了</p></div>
      <div class="sh-body"><div class="cards">${secs}</div>${deltas ? `<div class="card" style="margin-top:10px"><b>这一周的关系变化</b><div class="deltas">${deltas}</div></div>` : ''}</div>
      <div class="sh-foot"><button class="choice primary" data-choice="next">进入下一章<small>${esc(next.title)}</small></button></div>`, 'center full');
    return;
  }
  const isIntro = m.kind === 'info' && CHAPTERS.some((c) => c && c.title === m.title);
  const choices = m.choices.map((c) => `<button class="choice${m.kind === 'info' ? ' primary' : ''}" data-choice="${c.id}">${esc(c.label)}${c.desc ? `<small>${esc(c.desc)}</small>` : ''}</button>`).join('');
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

function valueBars(v) {
  const max = Math.max(6, ...Object.values(v).map(Math.abs));
  return `<div class="values">${Object.entries(v).map(([k, n]) => `<span>${VALUE_NAMES[k]}</span><span class="bar"><i class="${n < 0 ? 'neg' : ''}" style="width:${Math.round((Math.abs(n) / max) * 100)}%"></i></span><em style="font-style:normal;font-variant-numeric:tabular-nums">${n > 0 ? '+' : ''}${n}</em>`).join('')}</div>`;
}

function renderEnding() {
  audio.play('chapter');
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

function renderTasks() {
  const ch = chapterOf(s);
  const list = tasksOf().map((t) => `<li class="${t.done ? 'done' : ''}"><span class="tick">${t.done ? '✓' : ''}</span><div><div>${esc(t.text)}</div>${t.hint && !t.done ? `<small>${esc(t.hint)}</small>` : ''}</div></li>`).join('');
  openSheet(`${head(`${SEASON_ICON[s.chapter]} 本章目标`, esc(ch.title))}<div class="sh-body"><ul class="tasks">${list}</ul><p class="help dim">目标只是提示,不是任务。错过了也没关系,故事会照常往下走。</p></div>`, 'center');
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
  const fsBtn = document.fullscreenEnabled ? `<button data-act="fullscreen">${document.fullscreenElement ? '退出全屏' : '全屏'}</button>` : '';
  openSheet(`${head('菜单', '游戏已暂停')}
    <div class="sh-body"><div class="menu">
      <div class="row"><span>音乐</span>${seg('music', [[0, '关'], [0.3, '低'], [0.6, '中'], [1, '高']], settings.music)}</div>
      <div class="row"><span>音效</span>${seg('sfx', [[0, '关'], [0.4, '低'], [0.8, '中'], [1, '高']], settings.sfx)}</div>
      <div class="row"><span>时间流速</span>${seg('speed', [[0.5, '慢'], [1, '正常'], [2, '快']], settings.speed)}</div>
      <div class="row"><span>文字大小</span>${seg('fs', [['s', '小'], ['m', '中'], ['l', '大']], settings.fs)}</div>
      <div class="row"><span>逐字显示台词</span>${seg('typing', [[1, '开'], [0, '关']], settings.typing)}</div>
      <div class="card"><b>怎么玩</b><ul class="help-list">
        <li>点地面走过去,点人物交谈,点 <span style="color:var(--gold)">黄色气泡</span> 互动;键盘用 WASD 移动、E 交互。</li>
        <li>交谈时先选语气,再选话题。同一个话题一天只能聊一次。聊完会显示关系变化。</li>
        <li>人物头上有 💬 表示今天还有话可聊。点顶部的目标栏查看本章清单。</li>
        <li>工作、交谈都耗精力;睡觉(20:00 后)和吃饭能恢复。</li>
        <li>门上有 🔒 表示主人不在。向周姨借钥匙可以进去,后果自负。</li>
        <li>每章一周,周日晚上结束。你的选择会带到下一章。</li>
      </ul></div>
      <div class="btnrow"><button data-act="close">继续游戏</button>${fsBtn}<button data-act="tutorial">重看新手引导</button></div>
      <div class="btnrow"><button data-act="title">保存并回到标题</button><button data-act="ask-restart" class="danger">重新开始</button></div>
      <p class="help dim" style="text-align:center">每天早上、切出页面时自动存档 · 第 ${s.chapter} 章 第 ${s.day} 天</p>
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
  if (b.dataset.tone) { G.setTone(s, b.dataset.tone); }
  else if (b.dataset.topic) { finishTyping(); G.say(s, b.dataset.topic); }
  else if (b.dataset.choice) { audio.play('select'); G.chooseModal(s, b.dataset.choice); }
  else if (b.dataset.set) {
    const k = b.dataset.set;
    settings[k] = k === 'fs' ? b.dataset.v : Number(b.dataset.v);
    applySettings();
    hudKey = '';
    if (k === 'sfx') audio.play('select');
  } else {
    const a = b.dataset.act;
    if (a === 'close') closePanel();
    else if (a === 'restart') { try { localStorage.removeItem('same-roof-save-v1'); } catch (e) { /* 忽略 */ } location.reload(); }
    else if (a === 'ask-restart') panel = 'confirm-restart';
    else if (a === 'menu') panel = 'menu';
    else if (a === 'title') { G.save(s); location.reload(); }
    else if (a === 'tutorial') { settings.tutDone = false; settings.tut = 0; applySettings(); tut = { step: 0, t: 0, start: { ...s.player } }; panel = null; }
    else if (a === 'fullscreen') {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
      setTimeout(() => { sheetKey = ''; }, 300);
    }
  }
  sheetKey = '';
});
ui.scrim.addEventListener('click', () => {
  if (panel) closePanel();
  else if (s && s.mode === 'dialogue') { finishTyping(); G.endDialogue(s); }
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
ui.goal.onclick = () => togglePanel('tasks');
ui.act.onclick = () => { if (s && s.mode === 'play' && !panel) { G.interact(s); pending = null; sheetKey = ''; } };
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (b && !b.dataset.choice && !b.dataset.set) audio.play('click');
}, true);

/* ---------- 点按 / 鼠标 ---------- */
let pending = null; // 走过去后要交互的目标
let press = null;
function worldPoint(ev) {
  const r = cv.getBoundingClientRect();
  return R.toWorld(ev.clientX - r.left, ev.clientY - r.top);
}
let lockedWarn = 0;
function warnIfLocked(p) {
  const loc = World.locationOf(p.x, p.y);
  if (loc && loc !== 'hall' && G.isLocked(s, loc) && G.playerLoc(s) !== loc && performance.now() - lockedWarn > 2500) {
    lockedWarn = performance.now();
    audio.play('locked');
    G.toast(s, `${World.LOCS[loc].name}的门锁着,主人不在。`);
  }
}
function goTo(p) {
  const hit = G.entityAt(s, p.x, p.y);
  if (hit) {
    const near = G.nearest(s);
    if (G.sameTarget(near, hit)) { G.interact(s, hit); pending = null; sheetKey = ''; return; }
    pending = hit;
    const pos = hit.type === 'npc' ? s.npcs[hit.id] : hit.obj;
    if (hit.type === 'npc') pending.at = { x: pos.x, y: pos.y };
    warnIfLocked(pos);
    s.player.path = G.planPlayerPath(s, pos.x, pos.y + (hit.type === 'npc' ? 14 : 4));
    return;
  }
  pending = null;
  warnIfLocked(p);
  s.player.path = G.planPlayerPath(s, p.x, p.y);
}
cv.addEventListener('pointerdown', (ev) => {
  audio.init();
  if (!s || s.mode !== 'play' || panel) return;
  ev.preventDefault();
  try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* 部分浏览器的触摸指针不支持捕获 */ }
  press = { id: ev.pointerId, t: performance.now(), last: 0 };
  goTo(worldPoint(ev));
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
  audio.init();
  const k = ev.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
  if (k === 'escape') {
    if (panel) closePanel();
    else if (s.mode === 'dialogue') { finishTyping(); G.endDialogue(s); }
    else if (s.mode === 'play') panel = 'menu';
  } else if (k === 'e' || k === 'enter' || k === ' ') {
    if (tw) finishTyping();
    else if (s.mode === 'play' && !panel) G.interact(s);
    else if (s.mode === 'modal' && !panel && s.modal.choices && s.modal.choices.length === 1) { audio.play('select'); G.chooseModal(s, s.modal.choices[0].id); }
  } else if (k === 'j') togglePanel('diary');
  else if (k === 'p') togglePanel('people');
  else if (k === 'g') togglePanel('tasks');
  else if (k === 't') { s.fast = !s.fast; hudKey = ''; }
  else if (s.mode === 'dialogue' && !panel && /^[1-9]$/.test(k)) {
    const list = G.dialogueTopics(s);
    const t = list[Number(k) - 1];
    if (t && !t.done) { finishTyping(); G.say(s, t.id); }
  } else keys.add(k);
  sheetKey = '';
});
addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

/* ---------- 换天过场 ---------- */
let lastDay = null;
function dayCard() {
  const key = `${s.chapter}-${s.day}`;
  if (lastDay === null) { lastDay = key; return; }
  if (key === lastDay) return;
  const sameChapter = lastDay.split('-')[0] === String(s.chapter);
  lastDay = key;
  if (!sameChapter) return; // 新章节有开场卡片
  audio.play('sleep');
  const fainted = s.minute === 9 * 60;
  ui.daycard.innerHTML = `<div class="dc-season">${SEASON_ICON[s.chapter]} ${esc(chapterOf(s).season)}</div><div class="dc-day">${DAY_NAMES[s.day]}</div><div class="dc-sub">第 ${s.day} 天 / 7 · ${fainted ? '你在原地睡着了' : '新的一天'}</div>`;
  ui.daycard.classList.remove('hidden', 'out');
  clearTimeout(dayCard.t1); clearTimeout(dayCard.t2);
  dayCard.t1 = setTimeout(() => ui.daycard.classList.add('out'), 1500);
  dayCard.t2 = setTimeout(() => ui.daycard.classList.add('hidden'), 2300);
}

/* ---------- 头顶气泡与飘字 ---------- */
const bubbles = {};
const later = [];
const floats = [];
let barkTimer = 3;
let snap = null;
function takeSnap() {
  return { ch: s.chapter, money: s.money, known: s.knows.player.length, rel: Object.fromEntries(NPC_IDS.map((id) => [id, { ...s.rel[id] }])) };
}
function pushFloat(id, text, color) {
  const slot = floats.filter((f) => f.id === id).length;
  floats.push({ id, text, color, age: 0, slot });
}
function updateLife(dt) {
  for (const [id, b] of Object.entries(bubbles)) { b.age += dt; if (b.age > b.dur) delete bubbles[id]; }
  for (let i = later.length - 1; i >= 0; i--) {
    later[i].wait -= dt;
    if (later[i].wait <= 0) { const l = later.splice(i, 1)[0]; if (s.npcs[l.id] && s.npcs[l.id].visible) bubbles[l.id] = { text: l.text, age: 0, dur: 3.2 }; }
  }
  for (let i = floats.length - 1; i >= 0; i--) { floats[i].age += dt; if (floats[i].age > 1.8) floats.splice(i, 1); }

  // 关系、金钱、秘密的变化
  if (!snap || snap.ch !== s.chapter) snap = takeSnap();
  const now = takeSnap();
  const inDlg = s.mode === 'dialogue';
  for (const id of NPC_IDS) {
    const a = snap.rel[id];
    const b = now.rel[id];
    const dt2 = b.trust - a.trust;
    const dc = b.close - a.close;
    if (!inDlg && (dt2 || dc)) {
      const who = s.npcs[id].visible ? id : 'player';
      const name = who === 'player' ? NPC_INFO[id].name : '';
      if (dt2) pushFloat(who, `${name}信任 ${dt2 > 0 ? '+' : ''}${dt2}`, dt2 > 0 ? '#9be28f' : '#ff9a8a');
      if (dc) pushFloat(who, `${name}亲近 ${dc > 0 ? '+' : ''}${dc}`, '#c9b4ff');
      audio.play(dt2 < 0 ? 'bad' : 'good');
    }
  }
  if (now.money !== snap.money) pushFloat('player', `${now.money > snap.money ? '+' : '−'}¥${Math.abs(now.money - snap.money).toLocaleString('zh-CN')}`, now.money > snap.money ? '#ffd76a' : '#ff9a8a');
  if (now.known > snap.known) { if (!inDlg) pushFloat('player', '🔒 新的秘密', '#e6c78a'); audio.play('secret'); }
  snap = now;

  // 随口一句
  if (s.mode !== 'play' || panel) return;
  barkTimer -= dt;
  if (barkTimer > 0) return;
  barkTimer = 5 + Math.random() * 6;
  const near = NPC_IDS.filter((id) => s.npcs[id].visible && !bubbles[id] && World.dist(s.npcs[id], s.player) < 240);
  if (!near.length) return;
  const id = near[Math.floor(Math.random() * near.length)];
  const others = NPC_IDS.filter((o) => o !== id && s.npcs[o].visible && World.dist(s.npcs[o], s.npcs[id]) < 80);
  const b = barkFor(s, id, others);
  if (!b) return;
  b.lines.forEach(([who, text], i) => {
    if (i === 0) bubbles[who] = { text, age: 0, dur: 3.2 };
    else later.push({ id: who, text, wait: 1.9 * i });
  });
}

/* ---------- 新手引导 ---------- */
let tut = null;
const TUT = [
  { text: () => (touch ? '点一下地面,角色会走过去。' : '用 WASD / 方向键走动,或者用鼠标点地面。'), done: () => World.dist(s.player, tut.start) > 30 },
  { text: () => '头上有 💬 的人今天有话可聊。点林舒,走过去和她说话。', done: () => s.mode === 'dialogue' },
  { text: () => '先选一种语气,再点一个话题。同一句话换种语气,对方的反应会不一样。', done: () => s.dlg && s.dlg.lines.length > 2, where: 'top' },
  { text: () => '黄色气泡是能互动的东西。回家点电脑,推进晋升方案。', done: () => s.progress > 0 || tut.t > 40 },
  { text: () => '工作和交谈都耗精力(顶栏 ⚡)。点顶部的目标栏,可以看本章要做的事。', done: () => tut.t > 8 },
];
function updateTutorial(dt) {
  if (!tut || settings.tutDone || s.chapter !== 1) { ui.hint.classList.add('hidden'); return; }
  const st = TUT[tut.step];
  if (!st) { settings.tutDone = true; applySettings(); tut = null; ui.hint.classList.add('hidden'); return; }
  if (st.done()) { tut.step++; tut.t = 0; audio.play('select'); return; }
  const blocked = panel || (s.mode === 'modal') || (s.mode === 'dialogue' && st.where !== 'top') || (s.mode === 'play' && st.where === 'top');
  if (blocked) { ui.hint.classList.add('hidden'); if (st.where === 'top' && s.mode === 'play' && tut.step === 2) tut.step = 1; return; }
  tut.t += dt;
  const html = `<span class="hint-n">${tut.step + 1}/${TUT.length}</span><span>${esc(st.text())}</span><button data-act="skip-tut">跳过</button>`;
  if (ui.hint._h !== html) { ui.hint.innerHTML = html; ui.hint._h = html; }
  ui.hint.classList.toggle('top', st.where === 'top');
  ui.hint.style.top = st.where === 'top' ? `${ui.hud.offsetHeight + 8}px` : '';
  ui.hint.classList.remove('hidden');
}
ui.hint.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-act="skip-tut"]')) { settings.tutDone = true; applySettings(); tut = null; ui.hint.classList.add('hidden'); }
});

/* ---------- 主循环 ---------- */
let last = performance.now();
let pendingCheck = 0;
let walked = 0;
let lastPos = null;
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
          else if (!pending.at || Math.hypot(pending.at.x - n.x, pending.at.y - n.y) > 12) {
            pending.at = { x: n.x, y: n.y }; // 对方走动了才重新规划
            s.player.path = G.planPlayerPath(s, n.x, n.y + 14);
          }
        } else if (!s.player.path.length && !G.sameTarget(G.nearest(s), pending)) pending = null;
      }
      G.tick(s, dt);
    }
    // 脚步声与进出门
    if (lastPos) {
      walked += Math.hypot(s.player.x - lastPos.x, s.player.y - lastPos.y);
      if (walked > 24) { walked = 0; audio.play('step'); }
      const a = World.locationOf(lastPos.x, lastPos.y);
      const b = World.locationOf(s.player.x, s.player.y);
      if (a && b && a !== b && (a === 'hall' || b === 'hall')) audio.play('door');
    }
    lastPos = { x: s.player.x, y: s.player.y };
    audio.setMood(s.chapter, s.minute / 60, !!panel || s.mode !== 'play');
    dayCard();
    updateLife(dt);
    updateTutorial(dt);
    renderHud();
    R.frame(s, { isLocked: G.isLocked, nearest: G.nearest, objects: objectsOf, fresh: G.hasFreshTopic, bubbles, floats }, dt, t);
    renderToasts();
    renderAct();
    renderSheet();
    stepTyping(dt);
  }
  requestAnimationFrame(frame);
}

function onResize() { R.resize(); hudKey = ''; if (s) R.snap(s); }
addEventListener('resize', onResize);
addEventListener('orientationchange', () => setTimeout(onResize, 200));
// 手机切到别的 App 时随时可能被关掉,离开就存一次
const saveNow = () => { if (s && (s.mode === 'play' || s.mode === 'dialogue')) G.save(s); };
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
addEventListener('pagehide', saveNow);

function start(state) {
  audio.init();
  s = state;
  s.player.path = [];
  s.speed = settings.speed;
  window.__game = s; // 便于调试与自动化测试
  window.__G = G;
  window.__R = R;
  window.__A = audio;
  ui.title.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  ui.goal.classList.remove('hidden');
  R.resize();
  hudKey = '';
  renderHud();
  R.snap(s);
  sheetKey = '';
  lastDay = `${s.chapter}-${s.day}`;
  snap = null;
  if (!settings.tutDone && s.chapter === 1) tut = { step: 0, t: 0, start: { ...s.player } };
}
$('btn-new').onclick = () => {
  const g = G.newGame();
  const sel = document.querySelector('input[name="pron"]:checked');
  g.flags.jiang_pron = sel ? sel.value : '她';
  G.showIntro(g);
  start(g);
};
$('btn-continue').onclick = () => start(G.load() || G.newGame());
const info = G.saveInfo();
if (info) {
  const b = $('btn-continue');
  b.classList.remove('hidden');
  b.innerHTML = `继续<small>${SEASON_ICON[info.chapter]} ${esc(info.season)} · ${esc(info.dayName)} ${hhmm(info.time)}</small>`;
}
requestAnimationFrame(frame);
