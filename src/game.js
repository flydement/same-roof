// 游戏逻辑(无 DOM 依赖,可在 Node 中测试)。
import * as World from './world.js';
import {
  NPC_INFO, NPC_IDS, SECRETS, schedule, objectsOf, topicsFor, runTopic,
  openingLine, DAY_NAMES, CHAPTERS, chapterOf, rosterOf,
} from './data.js';
import { clamp } from './shared.js';
import { buildFinal } from './final.js';

export const SEC_PER_MIN = 0.4; // 现实 0.4 秒 = 游戏 1 分钟
export const START_MIN = 7 * 60;
const NPC_SPEED = 90;
const PLAYER_SPEED = 150;
const SAVE_KEY = 'same-roof-save-v1';

export function newGame() {
  const s = {
    mode: 'play', // play | dialogue | modal | ended
    chapter: 1,
    day: 1,
    minute: START_MIN,
    acc: 0,
    player: { x: 146, y: 150 },
    npcs: {},
    rel: {},
    values: { honesty: 0, loyalty: 0, fairness: 0, selfish: 0, care: 0 },
    flags: {},
    knows: { player: [] },
    told: [],
    progress: 0,
    energy: 100,
    money: 5000,
    summaries: [],
    log: [],
    used: {},
    fired: {},
    toasts: [],
    dlg: null,
    modal: null,
    ending: null,
  };
  for (const id of NPC_IDS) {
    s.rel[id] = { trust: 0, close: 0, debt: 0 };
    s.knows[id] = [];
    s.npcs[id] = { id, x: 0, y: 0, loc: 'out', dest: 'out', path: [], visible: false, exit: false };
  }
  s.relStart = snapRel(s);
  placeNpcs(s);
  addLog(s, '搬进这栋老公寓的第一周。周五晚上要交晋升材料,隔壁的林舒是你的竞争对手。');
  return s;
}


/** 章节开场说明(由界面层在开始新游戏时调用)。 */
export function showIntro(s) {
  const ch = chapterOf(s);
  showInfo(s, ch.title, ch.intro(s));
}

/* ---------- 工具 ---------- */
const snapRel = (s) => Object.fromEntries(NPC_IDS.map((id) => [id, { ...s.rel[id] }]));

export function addLog(s, text) {
  s.log.push({ chapter: s.chapter, day: s.day, minute: s.minute, text });
}
export function toast(s, text) {
  s.toasts.push({ text, t: 5 });
}
export const know = (s, who, id) => s.knows[who].includes(id);
export function clockText(s) {
  const h = Math.floor(s.minute / 60);
  const m = Math.floor(s.minute % 60);
  return `${DAY_NAMES[s.day]} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** NPC 此刻的物理位置(门洞算走廊);不在楼里返回 'out'。 */
export function npcLoc(s, id) {
  const n = s.npcs[id];
  if (!n.visible) return 'out';
  return World.locationOf(n.x, n.y) || 'hall';
}
export function playerLoc(s) {
  return World.locationOf(s.player.x, s.player.y) || 'hall';
}

/* ---------- 门锁 ---------- */
// 房主不在里面时上锁;房主不在本章名单里表示空房。周姨借出的钥匙当天可开林舒、陈野、江黎的门。
const OWNER = { lin: 'lin', chen: 'chen', zhou: 'zhou', stair: 'jiang' };
export function isLocked(s, locId) {
  const owner = OWNER[locId];
  if (!owner) return false;
  if (!rosterOf(s).includes(owner)) return false;
  if (npcLoc(s, owner) === locId) return false;
  if (locId === 'chen' && npcLoc(s, 'su') === 'chen') return false;
  if (s.flags.key_day === s.day && locId !== 'zhou') return false;
  return true;
}
const blockedFor = (s) => (locId) => {
  if (!isLocked(s, locId)) return false;
  // 已经在房间或门洞里的人可以出来
  return playerLoc(s) !== locId && World.locationOf(s.player.x, s.player.y) !== locId;
};

/* ---------- NPC 移动 ---------- */
function planPath(n, from, to) {
  const A = World.LOCS[from];
  const B = World.LOCS[to];
  const idx = NPC_INFO[n.id].idx;
  const p = [];
  if (from !== 'hall') {
    p.push({ x: A.cx, y: A.doorIn.y });
    p.push({ x: A.cx, y: World.CORRIDOR_Y });
  }
  if (to === 'hall') {
    p.push(World.spot('hall', idx));
  } else {
    p.push({ x: B.cx, y: World.CORRIDOR_Y });
    p.push({ x: B.cx, y: B.doorIn.y });
    p.push(World.spot(to, idx));
  }
  return p;
}

function placeNpcs(s) {
  for (const id of NPC_IDS) {
    const n = s.npcs[id];
    const want = schedule(id, s);
    n.path = [];
    n.exit = false;
    n.dest = want;
    n.loc = want;
    if (want === 'out') {
      n.visible = false;
    } else {
      const sp = World.spot(want, NPC_INFO[id].idx);
      n.x = sp.x;
      n.y = sp.y;
      n.visible = true;
    }
  }
}

function retarget(s) {
  for (const id of NPC_IDS) {
    const n = s.npcs[id];
    if (n.path.length) continue;
    const want = schedule(id, s);
    if (want === n.loc) continue;
    n.dest = want;
    if (n.loc === 'out') {
      // 从楼梯间进来
      const st = World.LOCS.stair;
      n.x = st.cx;
      n.y = st.doorIn.y;
      n.visible = true;
      n.loc = 'stair';
      if (want === 'stair') {
        n.path = [World.spot('stair', NPC_INFO[id].idx)];
        continue;
      }
    }
    if (want === 'out') {
      const st = World.LOCS.stair;
      if (n.loc === 'stair') {
        n.path = [{ x: st.cx, y: st.doorIn.y }];
      } else {
        n.path = planPath(n, n.loc, 'stair');
        n.path.pop(); // 去掉楼梯间内的站位,停在门口后消失
      }
      n.exit = true;
    } else {
      n.path = planPath(n, n.loc, want);
    }
  }
}

export function stepNpcs(s, dt) {
  for (const id of NPC_IDS) {
    const n = s.npcs[id];
    if (!n.path.length) continue;
    let left = NPC_SPEED * dt;
    while (left > 0 && n.path.length) {
      const t = n.path[0];
      const d = Math.hypot(t.x - n.x, t.y - n.y);
      if (d <= left) {
        n.x = t.x;
        n.y = t.y;
        left -= d;
        n.path.shift();
      } else {
        n.x += ((t.x - n.x) / d) * left;
        n.y += ((t.y - n.y) / d) * left;
        left = 0;
      }
    }
    if (!n.path.length) {
      n.loc = n.dest;
      if (n.exit) {
        n.exit = false;
        n.visible = false;
        n.loc = 'out';
      }
    }
  }
}

/* ---------- 时间 ---------- */
function clockMinute(s) {
  s.minute += 1;
  if (s.minute >= 1440) {
    endOfDay(s, false);
    return;
  }
  retarget(s);
  fireEvents(s);
}

/** 行动消耗时间:逐分钟推进,NPC 同步移动。 */
export function advanceMinutes(s, n) {
  for (let i = 0; i < n && s.mode !== 'ended'; i++) {
    const day = s.day;
    clockMinute(s);
    if (s.day !== day) break;
    for (let k = 0; k < 4; k++) stepNpcs(s, SEC_PER_MIN / 4);
  }
}

/** 实时推进。 */
export function tick(s, dt) {
  for (const t of s.toasts) t.t -= dt;
  s.toasts = s.toasts.filter((t) => t.t > 0);
  if (s.mode !== 'play') return;
  stepNpcs(s, dt);
  s.acc += dt * (s.fast ? 3 : 1) * (s.speed || 1);
  while (s.acc >= SEC_PER_MIN && s.mode === 'play') {
    s.acc -= SEC_PER_MIN;
    clockMinute(s);
  }
}

/** 一天结束。sleep 为 true 表示在家睡觉,否则是 24:00 昏倒。 */
export function endOfDay(s, sleep) {
  processOvernight(s);
  if (s.day >= 7) {
    chapterEnd(s);
    return;
  }
  s.day += 1;
  s.minute = sleep ? START_MIN : 9 * 60;
  s.energy = sleep ? (chapterOf(s).sleepEnergy ?? 100) : 60;
  s.acc = 0;
  s.dlg = null;
  s.modal = null;
  s.mode = 'play';
  if (!sleep) {
    toast(s, '你熬到了极限,在原地睡着了。醒来已经是上午九点。');
    s.player.x = 146;
    s.player.y = 150;
  } else {
    s.player.x = 146;
    s.player.y = 150;
  }
  placeNpcs(s);
  fireEvents(s);
  save(s);
}

function chapterEnd(s) {
  const ch = chapterOf(s);
  const sections = ch.summary(s);
  s.summaries.push({ chapter: s.chapter, title: ch.title, sections });
  s.dlg = null;
  if (s.chapter >= CHAPTERS.length - 1) {
    s.ending = buildFinal(s);
    s.mode = 'ended';
    s.modal = null;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 非浏览器 */ }
    return;
  }
  s.mode = 'modal';
  s.modal = {
    kind: 'chapter', title: `${ch.title} · 结束`, sections,
    deltas: NPC_IDS.map((id) => ({ id, from: (s.relStart || {})[id]?.trust ?? 0, to: s.rel[id].trust, met: !!s.flags['met_' + id] }))
      .filter((d) => d.met || d.from !== d.to),
    choices: [{ id: 'next', label: `进入下一章:${CHAPTERS[s.chapter + 1].title}`, desc: '' }],
  };
}

export function startChapter(s, n) {
  s.chapter = n;
  s.day = 1;
  s.minute = START_MIN;
  s.acc = 0;
  s.energy = 100;
  s.progress = 0;
  s.used = {};
  s.fired = {};
  s.told = [];
  s.toasts = [];
  s.dlg = null;
  s.modal = null;
  s.mode = 'play';
  delete s.flags.key_day;
  s.player.x = 146;
  s.player.y = 150;
  s.relStart = snapRel(s);
  const ch = chapterOf(s);
  if (ch.onStart) ch.onStart(s, API);
  placeNpcs(s);
  addLog(s, ch.title);
  save(s);
  showIntro(s);
}

/** 过夜结算:流言扩散、被发现的后果。 */
function processOvernight(s) {
  for (const id of s.told) {
    const sec = SECRETS[id];
    for (const who of NPC_IDS) {
      if (who !== sec.subject && !know(s, who, id)) s.knows[who].push(id);
    }
    const subj = sec.subject;
    s.rel[subj].trust = clamp(s.rel[subj].trust - 2, -3, 6);
    s.flags['exposed_' + subj] = true;
    addLog(s, `「${sec.title}」传开了。${NPC_INFO[subj].name}看你的眼神变了。`);
  }
  s.told = [];
  for (const who of ['lin', 'chen']) {
    if (s.flags['searched_' + who] && !s.flags[who + '_suspects']) {
      s.flags[who + '_suspects'] = true;
      s.rel[who].trust = clamp(s.rel[who].trust - 2, -3, 6);
      addLog(s, `周姨嘴不严,${NPC_INFO[who].name}听说有人进过自己家。`);
    }
  }
  if (s.flags.relay_told && !s.flags.chen_miffed) {
    s.flags.chen_miffed = true;
    s.rel.chen.trust = clamp(s.rel.chen.trust - 1, -3, 6);
    addLog(s, '苏然问起了陈野的顾虑,他猜到了是谁说的。');
  }
}

/* ---------- 事件 ---------- */
function fireEvents(s) {
  for (const e of chapterOf(s).events) {
    if (s.fired[e.id] || e.day !== s.day || s.minute < e.at) continue;
    s.fired[e.id] = true;
    if (e.cue) {
      const loc = playerLoc(s);
      if (loc === 'hall' || loc === 'kitchen' || loc === 'stair') toast(s, e.text);
    } else {
      e.run(s, API);
    }
  }
}

/* ---------- 效果 ---------- */
export function applyFx(s, npcId, fx = {}) {
  const id = fx.npc || npcId;
  const r = id && s.rel[id];
  if (r) {
    r.trust = clamp(r.trust + (fx.trust || 0), -3, 6);
    r.close = clamp(r.close + (fx.close || 0), 0, 6);
    r.debt = clamp(r.debt + (fx.debt || 0), 0, 5);
  }
  for (const [k, v] of Object.entries(fx.v || {})) s.values[k] += v;
  Object.assign(s.flags, fx.flags || {});
  for (const sid of fx.learn || []) {
    if (!know(s, 'player', sid)) {
      s.knows.player.push(sid);
      addLog(s, `你得知了:${SECRETS[sid].title}。`);
    }
  }
  for (const sid of fx.tell || []) {
    s.told.push(sid);
    s.flags.told_count = (s.flags.told_count || 0) + 1;
    addLog(s, `你把「${SECRETS[sid].title}」告诉了周姨。`);
  }
  if (fx.progress) s.progress = clamp(s.progress + fx.progress, 0, 100);
  if (fx.money) s.money += fx.money;
  if (fx.energy) s.energy = clamp(s.energy + fx.energy, 0, 100);
  if (fx.usedKey) s.used[fx.usedKey] = true;
  if (fx.meal) s.used['meal_' + s.day] = (s.used['meal_' + s.day] || 0) + 1;
  if (fx.log) addLog(s, fx.log);
}

/* ---------- 玩家移动与交互 ---------- */
export function movePlayer(s, dx, dy, dt) {
  if (s.mode !== 'play' || (!dx && !dy)) return;
  const len = Math.hypot(dx, dy) || 1;
  const sp = PLAYER_SPEED * dt;
  let b = blockedFor(s);
  if (!World.canStand(s.player.x, s.player.y, b)) b = null; // 房主恰好离开时,不要把人卡在门洞里
  const nx = s.player.x + (dx / len) * sp;
  if (World.canStand(nx, s.player.y, b)) s.player.x = nx;
  const ny = s.player.y + (dy / len) * sp;
  if (World.canStand(s.player.x, ny, b)) s.player.y = ny;
}

/* ---------- 点击寻路(手机与鼠标) ---------- */
/** 规划玩家从当前位置走到 (tx,ty) 的路径:房间 → 门 → 走廊 → 门 → 房间。目标房间锁着时停在门外。 */
export function planPlayerPath(s, tx, ty) {
  const to = World.locationOf(tx, ty);
  if (!to) return [];
  const from = playerLoc(s);
  const doorOf = World.ROOM_IDS.find((id) => {
    const d = World.LOCS[id].door;
    return s.player.x >= d.x && s.player.x <= d.x + d.w && s.player.y >= d.y && s.player.y <= d.y + d.h;
  });
  const inDoor = !!doorOf;
  const path = [];
  // 正站在目标房间的门洞里:直接进门,不要先退回走廊
  if (doorOf && doorOf === to && !isLocked(s, to)) {
    const L = World.LOCS[to];
    return [{ x: L.cx, y: L.doorIn.y }, { x: tx, y: ty }];
  }
  if (from === to && !inDoor) return [{ x: tx, y: ty }];
  if (from !== 'hall') {
    const A = World.LOCS[from];
    path.push({ x: A.cx, y: A.doorIn.y });
    path.push({ x: A.cx, y: World.CORRIDOR_Y });
  } else if (inDoor) {
    path.push({ x: s.player.x, y: World.CORRIDOR_Y });
  }
  if (to === 'hall') {
    path.push({ x: tx, y: ty });
    return path;
  }
  const B = World.LOCS[to];
  path.push({ x: B.cx, y: World.CORRIDOR_Y });
  if (isLocked(s, to)) return path; // 锁着,只能走到门外
  path.push({ x: B.cx, y: B.doorIn.y });
  path.push({ x: tx, y: ty });
  return path;
}

/** 沿路径行走;被挡住时放弃路径。返回是否仍在走。 */
export function walkPath(s, dt) {
  const p = s.player.path;
  if (!p || !p.length || s.mode !== 'play') return false;
  let left = PLAYER_SPEED * dt;
  while (left > 0 && p.length) {
    const t = p[0];
    const d = Math.hypot(t.x - s.player.x, t.y - s.player.y);
    if (d < 1) { p.shift(); continue; }
    const step = Math.min(d, left);
    const bx = s.player.x;
    const by = s.player.y;
    movePlayer(s, t.x - bx, t.y - by, step / PLAYER_SPEED);
    const moved = Math.hypot(s.player.x - bx, s.player.y - by);
    if (moved < step * 0.05) { // 真被挡住了才放弃;帧间隔很短时 step 本身就很小,不算卡住
      s.player.stuck = (s.player.stuck || 0) + step;
      if (s.player.stuck > 3) { s.player.path = []; s.player.stuck = 0; return false; }
      break;
    }
    s.player.stuck = 0;
    left -= moved;
    if (moved < step * 0.5) break; // 擦墙时慢一点,下一帧继续
  }
  return p.length > 0;
}

/** 点在 (x,y) 上的人物或物件。 */
export function entityAt(s, x, y) {
  for (const id of NPC_IDS) {
    const n = s.npcs[id];
    if (n.visible && Math.hypot(n.x - x, n.y - 6 - y) < 20) return { type: 'npc', id };
  }
  for (const o of objectsOf(s)) {
    if (o.avail && !o.avail(s)) continue;
    if (Math.hypot(o.x - x, o.y - 10 - y) < 20) return { type: 'obj', obj: o };
  }
  return null;
}

export const sameTarget = (a, b) => !!a && !!b && a.type === b.type && (a.type === 'npc' ? a.id === b.id : a.obj.id === b.obj.id);

/** 话题里是否还有今天没聊过的。 */
export function hasFreshTopic(s, id) {
  return topicsFor(s, id).some((t) => !s.used[`${id}:${t.id}:${s.day}`]);
}

export function nearest(s) {
  let best = null;
  let bd = 1e9;
  for (const id of NPC_IDS) {
    const n = s.npcs[id];
    if (!n.visible) continue;
    const d = World.dist(s.player, n);
    if (d < 50 && d < bd) { bd = d; best = { type: 'npc', id }; }
  }
  if (best) return best;
  for (const o of objectsOf(s)) {
    if (o.avail && !o.avail(s)) continue;
    const d = World.dist(s.player, o);
    if (d < 42 && d < bd) { bd = d; best = { type: 'obj', obj: o }; }
  }
  return best;
}

export function promptText(s, target) {
  if (!target) return '';
  if (target.type === 'npc') return `E  与${NPC_INFO[target.id].name}交谈`;
  return `E  ${target.obj.label(s)}`;
}

function objCtx(s, obj) {
  const present = NPC_IDS.filter((id) => npcLoc(s, id) === obj.loc);
  return { present, locOf: (id) => npcLoc(s, id) };
}

export function interact(s, want) {
  if (s.mode !== 'play') return;
  const t = want || nearest(s);
  if (!t) return;
  if (t.type === 'npc') return openDialogue(s, t.id);
  const res = t.obj.act(s, objCtx(s, t.obj));
  if (res.sleep) {
    addLog(s, '你躺下了。');
    endOfDay(s, true);
    return;
  }
  if (res.open) return chapterOf(s).open(s, res.open, API);
  if (res.work) return doWork(s);
  showInfo(s, res.title, res.text);
  if (res.fx) {
    applyFx(s, null, res.fx);
    if (res.fx.time) advanceMinutes(s, res.fx.time);
  }
}

export const WORK_COST = 30;
export const workGain = (p) => Math.max(3, Math.round(10 - p / 15));

export function doWork(s) {
  if (s.progress >= 100) return showInfo(s, '电脑', '方案已经改到无可再改。');
  if (s.energy < WORK_COST) return showInfo(s, '电脑', '你太累了,盯着屏幕一个字也写不下去。去睡一觉,或者先吃点东西。');
  const lines = [
    '你打开文档,把思路一条条理清楚。',
    '你重写了第二部分,比上一版顺多了。',
    '你把数据补齐,并配上了图。',
    '你反复推敲措辞,删掉了三分之一。',
  ];
  const gain = workGain(s.progress);
  s.progress = clamp(s.progress + gain, 0, 100);
  s.energy = clamp(s.energy - WORK_COST, 0, 100);
  showInfo(s, '电脑', `${lines[Math.floor(s.progress / 25) % lines.length]}(完成度 ${s.progress}%,精力 ${s.energy})`);
  advanceMinutes(s, 60);
}

export function showInfo(s, title, text) {
  s.mode = 'modal';
  s.modal = { kind: 'info', title, text, choices: [{ id: 'ok', label: '继续', desc: '' }] };
}

export function openChoice(s, { tag, title, text, choices }) {
  s.mode = 'modal';
  s.modal = { kind: 'choice', tag, title, text, choices };
}

export function chooseModal(s, id) {
  const m = s.modal;
  if (!m) return;
  if (m.kind === 'info') {
    s.modal = null;
    s.mode = 'play';
    return;
  }
  if (m.kind === 'chapter') {
    startChapter(s, s.chapter + 1);
    return;
  }
  if (m.kind === 'choice') {
    s.modal = null;
    s.mode = 'play';
    chapterOf(s).handleModal(s, m.tag, id, API);
  }
}

/* ---------- 对话 ---------- */
export function openDialogue(s, npcId) {
  s.flags['met_' + npcId] = true;
  if (s.player.path) s.player.path = [];
  s.mode = 'dialogue';
  s.dlg = { npc: npcId, tone: 'gentle', lines: [openingLine(s, npcId)] };
}

export function dialogueTopics(s) {
  if (!s.dlg) return [];
  return topicsFor(s, s.dlg.npc).map((t) => ({
    ...t,
    done: !!s.used[`${s.dlg.npc}:${t.id}:${s.day}`],
  }));
}

export function setTone(s, tone) {
  if (s.dlg) s.dlg.tone = tone;
}

export function say(s, topicId) {
  const d = s.dlg;
  if (!d) return;
  if (!topicsFor(s, d.npc).some((x) => x.id === topicId)) return;
  const key = `${d.npc}:${topicId}:${s.day}`;
  if (s.used[key]) return;
  s.used[key] = true;
  const [text, fx] = runTopic(s, d.npc, topicId, d.tone);
  const label = topicsFor(s, d.npc).find((t) => t.id === topicId);
  d.lines.push({ you: true, text: `(${toneLabel(d.tone)})${label ? label.label : ''}` });
  d.lines.push(text);
  const before = { ...s.rel[d.npc] };
  const knew = s.knows.player.length;
  applyFx(s, d.npc, { energy: -4, ...fx });
  const after = s.rel[d.npc];
  const parts = [];
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
  if (after.trust !== before.trust) parts.push(`信任 ${sign(after.trust - before.trust)}`);
  if (after.close !== before.close) parts.push(`亲近 ${sign(after.close - before.close)}`);
  if (after.debt > before.debt) parts.push('你欠了一个人情');
  for (const sid of s.knows.player.slice(knew)) parts.push(`🔒 你得知了:${SECRETS[sid].title}`);
  if (parts.length) d.lines.push({ sys: parts.join(' · '), mood: after.trust - before.trust });
  advanceMinutes(s, fx.time ?? 10);
  if (s.dlg !== d) return; // 日期翻页后对话被清掉
}

const toneLabel = (t) => ({ gentle: '温和', frank: '坦率', avoid: '回避', hard: '强硬' }[t]);

export function endDialogue(s) {
  if (s.mode !== 'dialogue') return;
  s.dlg = null;
  s.mode = 'play';
}

/* ---------- 存档 ---------- */
export function save(s) {
  if (s.mode === 'ended' || (s.modal && s.modal.kind === 'chapter')) return; // 章节结算和结局不存,避免读档后重复结算
  try {
    const data = {
      chapter: s.chapter, money: s.money, summaries: s.summaries, day: s.day, minute: s.minute, rel: s.rel, values: s.values, flags: s.flags,
      knows: s.knows, told: s.told, progress: s.progress, energy: s.energy, relStart: s.relStart, log: s.log, used: s.used, fired: s.fired, savedAt: Date.now(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) { /* 非浏览器或存储不可用 */ }
}

export function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    const s = newGame();
    delete d.savedAt;
    Object.assign(s, d, { log: d.log });
    if (typeof s.energy !== 'number') s.energy = 100;
    for (const id of NPC_IDS) { if (!s.rel[id]) s.rel[id] = { trust: 0, close: 0, debt: 0 }; if (!s.knows[id]) s.knows[id] = []; }
    if (!s.relStart) s.relStart = snapRel(s);
    s.player = { x: 146, y: 150 };
    placeNpcs(s);
    return s;
  } catch (e) {
    return null;
  }
}
/** 存档摘要,用于标题画面的「继续」按钮。 */
export function saveInfo() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d) return null;
    const ch = CHAPTERS[d.chapter || 1];
    return { chapter: d.chapter || 1, season: ch.season, day: d.day, dayName: DAY_NAMES[d.day], time: d.minute, savedAt: d.savedAt };
  } catch (e) { return null; }
}
export const hasSave = () => {
  try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
};

const API = {
  addLog, toast, advanceMinutes, know, clamp, showInfo, openChoice, doWork, applyFx,
  npcLoc, playerLoc, startChapter, endOfDay,
};
