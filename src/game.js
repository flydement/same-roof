// 游戏逻辑(无 DOM 依赖,可在 Node 中测试)。
import * as World from './world.js';
import {
  NPC_INFO, NPC_IDS, SECRETS, schedule, OBJECTS, topicsFor, runTopic,
  openingLine, submitOptions, buildEnding, chenSuOutcome, DAY_NAMES,
} from './data.js';

export const SEC_PER_MIN = 0.4; // 现实 0.4 秒 = 游戏 1 分钟
export const START_MIN = 7 * 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const NPC_SPEED = 90;
const PLAYER_SPEED = 150;
const SAVE_KEY = 'same-roof-save-v1';

export function newGame() {
  const s = {
    mode: 'play', // play | dialogue | modal | ended
    day: 1,
    minute: START_MIN,
    acc: 0,
    player: { x: 146, y: 150 },
    npcs: {},
    rel: {},
    values: { honesty: 0, loyalty: 0, fairness: 0, selfish: 0, care: 0 },
    flags: {},
    knows: { player: [], lin: [], chen: [], su: [], zhou: [] },
    told: [],
    progress: 0,
    energy: 100,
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
    s.npcs[id] = { id, x: 0, y: 0, loc: 'out', dest: 'out', path: [], visible: false, exit: false };
  }
  placeNpcs(s);
  addLog(s, '搬进这栋老公寓的第一周。周五晚上要交晋升材料,隔壁的林舒是你的竞争对手。');
  return s;
}


/** 新游戏开场说明(由界面层在开始时调用)。 */
export function showIntro(s) {
  s.mode = 'modal';
  s.modal = {
    kind: 'info', title: '搬进来的第一周',
    text: '你刚搬进这栋老公寓。周五 22:00 前要交晋升材料,隔壁的林舒是你的竞争对手,同一个名额。\n\n你每天的精力有限:工作、交谈、翻找都会消耗,睡觉和吃东西能恢复。你不可能同时做完所有事。\n\n没有对错评分。你在这一周里做的事,人们会看到、记住。',
    choices: [{ id: 'ok', label: '开始', desc: '' }],
  };
}

/* ---------- 工具 ---------- */
export function addLog(s, text) {
  s.log.push({ day: s.day, minute: s.minute, text });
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
// 林舒、陈野、周姨的房间,房主不在里面时上锁;周姨借出的钥匙当天可开林舒、陈野家。
export function isLocked(s, locId) {
  if (!['lin', 'chen', 'zhou'].includes(locId)) return false;
  const owner = locId;
  if (npcLoc(s, owner) === locId) return false;
  if (locId === 'chen' && npcLoc(s, 'su') === 'chen') return false;
  if (s.flags.key_day === s.day && (locId === 'lin' || locId === 'chen')) return false;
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
    const want = schedule(id, s.day, s.minute, s.flags);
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
    const want = schedule(id, s.day, s.minute, s.flags);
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
  s.acc += dt * (s.fast ? 3 : 1);
  while (s.acc >= SEC_PER_MIN && s.mode === 'play') {
    s.acc -= SEC_PER_MIN;
    clockMinute(s);
  }
}

/** 一天结束。sleep 为 true 表示在家睡觉,否则是 24:00 昏倒。 */
export function endOfDay(s, sleep) {
  processOvernight(s);
  if (s.day >= 7) {
    finish(s);
    return;
  }
  s.day += 1;
  s.minute = sleep ? START_MIN : 9 * 60;
  s.energy = sleep ? 100 : 60;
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

function finish(s) {
  s.flags.chenSu = s.flags.chenSu || chenSuOutcome(s);
  s.ending = buildEnding(s);
  s.mode = 'ended';
  s.dlg = null;
  s.modal = null;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 非浏览器 */ }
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
const EVENTS = [
  { id: 'cue_lin', day: 2, at: 21 * 60, cue: true, text: '林舒家的门缝里传出压低的说话声,像在打电话。' },
  { id: 'cue_chen', day: 3, at: 21 * 60, cue: true, text: '隔壁传来提高的说话声,有人重重放下了杯子。' },
  { id: 'deadline', day: 5, at: 22 * 60, run: (s) => { if (!s.flags.submitted) submit(s, 'plain', true); } },
  { id: 'result', day: 6, at: 8 * 60, run: announce },
  { id: 'lin_found', day: 6, at: 12 * 60, run: linFound },
  { id: 'su_leave', day: 7, at: 18 * 60, run: suLeave },
  { id: 'lin_note', day: 7, at: 12 * 60, run: linNote },
];

function fireEvents(s) {
  for (const e of EVENTS) {
    if (s.fired[e.id] || e.day !== s.day || s.minute < e.at) continue;
    s.fired[e.id] = true;
    if (e.cue) {
      const loc = playerLoc(s);
      if (loc === 'hall' || loc === 'kitchen' || loc === 'stair') toast(s, e.text);
    } else {
      e.run(s);
    }
  }
}

export function submit(s, choice, auto = false) {
  const f = s.flags;
  f.submitted = true;
  f.submitChoice = choice;
  if (choice === 'help') {
    s.progress = Math.max(0, s.progress - 8);
    f.helped_lin = true;
    s.rel.lin.trust = clamp(s.rel.lin.trust + 2, -3, 6);
    s.values.care += 2;
    addLog(s, '你先花一小时帮林舒检查了她的材料,然后才提交自己的。');
    advanceMinutes(s, 60);
  } else if (choice === 'sabotage') {
    f.sabotaged = true;
    s.values.selfish += 2;
    s.values.fairness -= 2;
    s.values.honesty -= 1;
    addLog(s, '你在附言里写下了“林舒近期出勤不太稳定”。');
  } else if (choice === 'credit') {
    s.values.fairness += 2;
    s.values.honesty += 1;
    addLog(s, '你在致谢里写下了林舒的名字。');
  } else {
    if (f.lin_feedback) s.values.fairness -= 1;
    addLog(s, auto ? '截止时间到了,材料以当前状态自动提交。' : '你提交了材料。');
  }
  if (auto) toast(s, '截止时间到了,材料已自动提交。');
}

function announce(s) {
  const f = s.flags;
  const you = s.progress + (f.submitChoice === 'credit' ? 3 : 0);
  let lin = 65;
  if (f.helped_lin) lin += 10;
  if (f.sabotaged) lin -= 18;
  f.promoted = you > lin;
  f.promoResultSeen = true;
  const msg = f.promoted ? '邮件:你通过了本次晋升评审。' : '邮件:本次晋升的名额给了林舒。';
  addLog(s, msg);
  toast(s, msg);
}

function linFound(s) {
  if (!s.flags.sabotaged) return;
  s.flags.lin_found = true;
  s.rel.lin.trust = -3;
  addLog(s, '林舒看到了你附言里的那句话。');
  toast(s, '隔壁的门被关得很响。林舒看到了那句附言。');
}

function linNote(s) {
  if (s.flags.lin_found || s.rel.lin.trust < 3) return;
  const t = s.flags.lin_told_mother ? '门缝里塞进来一张纸条:“谢谢你这周问起我妈。”' : '门缝里塞进来一张纸条:“这周谢谢你。下次一起吃饭?”';
  addLog(s, t);
  toast(s, t);
}

function suLeave(s) {
  s.flags.chenSu = chenSuOutcome(s);
  const t = { together: '陈野拖着行李箱,跟着苏然一起下了楼。', distance: '苏然一个人拖着箱子下了楼。陈野站在楼梯口没动。', apart: '苏然一个人走了。陈野没有下楼。' }[s.flags.chenSu];
  addLog(s, t);
  toast(s, t);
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
  for (const o of OBJECTS) {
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

export function interact(s) {
  if (s.mode !== 'play') return;
  const t = nearest(s);
  if (!t) return;
  if (t.type === 'npc') return openDialogue(s, t.id);
  const res = t.obj.act(s, objCtx(s, t.obj));
  if (res.sleep) {
    addLog(s, '你躺下了。');
    endOfDay(s, true);
    return;
  }
  if (res.open === 'laptop') {
    s.mode = 'modal';
    s.modal = { kind: 'laptop', title: '电脑', text: '今天是提交日。22:00 截止,到时自动提交。', choices: [
      { id: 'work', label: '继续打磨方案(1 小时)', desc: `当前完成度 ${s.progress}%` },
      { id: 'submit', label: '现在提交', desc: '提交后无法再修改。' },
      { id: 'cancel', label: '先不动', desc: '' },
    ] };
    return;
  }
  if (res.work) return doWork(s);
  showInfo(s, res.title, res.text);
  if (res.fx) {
    applyFx(s, null, res.fx);
    if (res.fx.time) advanceMinutes(s, res.fx.time);
  }
}

export const WORK_COST = 30;
export const workGain = (p) => Math.max(3, Math.round(10 - p / 15));

function doWork(s) {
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

function showInfo(s, title, text) {
  s.mode = 'modal';
  s.modal = { kind: 'info', title, text, choices: [{ id: 'ok', label: '继续', desc: '' }] };
}

export function chooseModal(s, id) {
  const m = s.modal;
  if (!m) return;
  if (m.kind === 'info') {
    s.modal = null;
    s.mode = 'play';
    return;
  }
  if (m.kind === 'laptop') {
    if (id === 'cancel') { s.modal = null; s.mode = 'play'; return; }
    if (id === 'work') { s.modal = null; s.mode = 'play'; doWork(s); return; }
    if (id === 'submit') {
      s.modal = { kind: 'submit', title: '提交材料', text: '提交前,你还有一些选择。', choices: submitOptions(s) };
      return;
    }
  }
  if (m.kind === 'submit') {
    s.modal = null;
    s.mode = 'play';
    submit(s, id);
    showInfo(s, '已提交', '材料已经发出。结果周六早上公布。');
  }
}

/* ---------- 对话 ---------- */
export function openDialogue(s, npcId) {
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
  const key = `${d.npc}:${topicId}:${s.day}`;
  if (s.used[key]) return;
  s.used[key] = true;
  const [text, fx] = runTopic(s, d.npc, topicId, d.tone);
  const label = topicsFor(s, d.npc).find((t) => t.id === topicId);
  d.lines.push({ you: true, text: `(${toneLabel(d.tone)})${label ? label.label : ''}` });
  d.lines.push(text);
  applyFx(s, d.npc, { energy: -4, ...fx });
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
  try {
    const data = {
      day: s.day, minute: s.minute, rel: s.rel, values: s.values, flags: s.flags,
      knows: s.knows, told: s.told, progress: s.progress, log: s.log, used: s.used, fired: s.fired,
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
    Object.assign(s, d, { log: d.log });
    s.player = { x: 146, y: 150 };
    placeNpcs(s);
    return s;
  } catch (e) {
    return null;
  }
}
export const hasSave = () => {
  try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
};
