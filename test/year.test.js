import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/game.js';
import * as World from '../src/world.js';
import { NPC_IDS, schedule, topicsFor, runTopic, TONES, CHAPTERS, objectsOf, rosterOf } from '../src/data.js';

/** 直接跳到某一章,并带上给定的跨章状态。 */
function atChapter(n, flags = {}, extra = {}) {
  const s = G.newGame();
  s.flags.jiang_pron = '她';
  Object.assign(s.flags, flags);
  Object.assign(s, extra);
  G.startChapter(s, n);
  if (s.modal) G.chooseModal(s, 'ok');
  return s;
}
const go = (s, x, y) => { s.player.x = x; s.player.y = y; };
const at = (s, id) => { const o = objectsOf(s).find((x) => x.id === id); go(s, o.x, o.y); return o; };
function use(s, id) { at(s, id); G.interact(s); }
const ok = (s) => { while (s.modal && s.modal.kind === 'info') G.chooseModal(s, 'ok'); };
function setT(s, day, h) { s.day = day; s.minute = h * 60; }
function talk(s, npc, tone, ...topics) {
  G.openDialogue(s, npc);
  G.setTone(s, tone);
  for (const t of topics) G.say(s, t);
  G.endDialogue(s);
}
function runUntil(s, day, h) { while (!(s.day > day || (s.day === day && s.minute >= h * 60)) && s.mode !== 'ended' && s.modal?.kind !== 'chapter') G.advanceMinutes(s, 10); }
function finishChapter(s) { const c = s.chapter; while (s.chapter === c && s.mode !== 'ended' && s.modal?.kind !== 'chapter') G.advanceMinutes(s, 30); }

const RICH = {
  promoted: true, c2_data: true, c2_lin_scared: true, lin_told_mother: true, c2_resultSeen: true, c3_resultSeen: true,
  lin_unemployed: true, ma_unemployed: true, c2_cut: 'ma', c3_draft: true, c3_lent_lin: true, chenSu: 'distance',
  c3_jiang_state: 'together', c3_moment: 'yes', c4_dinner: true, c2_party_choice: 'callout',
};

test('所有章节 x 话题 x 语气都能运行(多种状态)', () => {
  let n = 0;
  for (const ch of [1, 2, 3, 4]) {
    for (const flags of [{}, RICH, { lin_found: true, chenSu: 'apart', c3_jiang_state: 'apart', c2_cut: 'lin', broke_promise: true }, { chenSu: 'together' }]) {
      const s = atChapter(ch, flags);
      s.knows.player = ['s_lin_mother', 's_chen_offer', 's_chen_fear', 's_ma_debt', 's_jiang_past', 's_zhou_sale'];
      for (const k of NPC_IDS) { s.rel[k].trust = 3; s.rel[k].close = 4; }
      for (const day of [1, 3, 5, 7]) {
        s.day = day;
        for (const npc of NPC_IDS) {
          for (const tp of topicsFor(s, npc)) {
            for (const tone of Object.keys(TONES)) {
              const [text, fx] = runTopic(s, npc, tp.id, tone);
              assert.equal(typeof text, 'string', `${ch}.${npc}.${tp.id}.${tone}`);
              assert.ok(text.length > 3);
              assert.equal(typeof fx, 'object');
              n++;
            }
          }
        }
      }
    }
  }
  assert.ok(n > 800, `只运行了 ${n} 条`);
});

test('所有物件都在自己的房间内,且站得上去', () => {
  for (const ch of [1, 2, 3, 4]) {
    const s = atChapter(ch);
    for (const o of objectsOf(s)) {
      const loc = o.loc === 'hall' ? World.LOCS.hall : World.LOCS[o.loc];
      assert.ok(World.locationOf(o.x, o.y) === o.loc || (o.loc === 'hall' && World.locationOf(o.x, o.y) === 'hall'), `${ch}.${o.id} 位置 ${o.x},${o.y}`);
      assert.ok(World.canStand(o.x, o.y, null), `${ch}.${o.id} 不可站立`);
    }
  }
});

test('所有章节日程只返回合法位置;名单外的人不在楼里', () => {
  for (const ch of [1, 2, 3, 4]) {
    for (const flags of [{}, { chenSu: 'together' }, { chenSu: 'distance' }, { ma_unemployed: true, c3_lin_leaving: true, c4_invite_lin: true }]) {
      const s = atChapter(ch, flags);
      for (let day = 1; day <= 7; day++) for (let h = 7; h < 24; h += 0.5) {
        s.day = day; s.minute = h * 60;
        for (const id of NPC_IDS) {
          const loc = schedule(id, s);
          assert.ok(loc === 'out' || World.LOCS[loc], `${ch}.${id}.${loc}`);
          if (!rosterOf(s).includes(id)) assert.equal(loc, 'out');
        }
      }
    }
  }
});

test('每章空转一遍:NPC 全程站在合法位置', () => {
  for (const ch of [1, 2, 3, 4]) {
    const s = atChapter(ch, { chenSu: 'distance' });
    let bad = 0;
    let guard = 0;
    while (s.chapter === ch && s.modal?.kind !== 'chapter' && s.mode !== 'ended' && guard++ < 5000) {
      G.advanceMinutes(s, 5);
      for (const id of NPC_IDS) { const n = s.npcs[id]; if (n.visible && !World.canStand(n.x, n.y, null)) bad++; }
    }
    assert.equal(bad, 0, `第 ${ch} 章`);
  }
});

test('整年空转:四章走完,出现全年结局', () => {
  const s = G.newGame();
  let guard = 0;
  const seen = [];
  while (s.mode !== 'ended' && guard++ < 200000) {
    if (s.modal?.kind === 'chapter') { seen.push(s.chapter); G.chooseModal(s, 'next'); }
    else if (s.mode === 'modal') G.chooseModal(s, 'ok');
    else G.advanceMinutes(s, 30);
  }
  assert.equal(s.mode, 'ended');
  assert.deepEqual(seen, [1, 2, 3]);
  assert.equal(s.summaries.length, 4);
  const titles = s.ending.sections.map((x) => x.title);
  for (const t of ['工作与钱', '林舒', '小马', '陈野与苏然', '江黎', '周姨与这栋楼', '年夜饭', '家人', '你是怎样的人']) assert.ok(titles.includes(t), t);
  assert.ok(s.ending.title.includes('一个人走完'));
});

/* ---------------- 第二章 ---------------- */
test('第二章:查看数据后才能在周五提交;三种推荐给出不同后果', () => {
  const run = (choice, pre = {}) => {
    const s = atChapter(2, { chenSu: 'together', ...pre });
    use(s, 'laptop'); ok(s);
    assert.ok(s.flags.c2_data);
    setT(s, 5, 10);
    use(s, 'laptop');
    assert.equal(s.modal.tag, 'eval');
    G.chooseModal(s, choice); ok(s);
    runUntil(s, 6, 9);
    return s;
  };
  const a = run('lin');
  assert.ok(a.flags.lin_unemployed);
  assert.equal(a.money, 5000 + 1000);
  const b = run('ma');
  assert.ok(b.flags.ma_unemployed && !b.flags.lin_unemployed);
  const c = run('refuse');
  assert.ok(c.flags.c2_refused && !c.flags.lin_unemployed && !c.flags.ma_unemployed);
  assert.equal(c.money, 4000);
  const d = run('buck');
  assert.ok(d.flags.lin_unemployed);
});

test('第二章:曾向林舒承诺却推荐裁她,诚实值下降并记录食言', () => {
  const s = atChapter(2, { chenSu: 'together', promised_lin: true });
  setT(s, 5, 10);
  use(s, 'laptop');
  G.chooseModal(s, 'lin'); ok(s);
  assert.ok(s.flags.broke_promise);
  assert.equal(s.values.honesty, -2);
});

test('第二章:提醒小马后,被裁的小马能找到下家', () => {
  const s = atChapter(2, { chenSu: 'together' });
  s.rel.ma.trust = 3;
  setT(s, 3, 12);
  talk(s, 'ma', 'gentle', 'warn');
  assert.ok(s.flags.ma_warned);
  setT(s, 5, 10);
  use(s, 'laptop'); G.chooseModal(s, 'ma'); ok(s);
  runUntil(s, 6, 9);
  assert.ok(s.flags.ma_landed);
});

test('第二章:没有 s_lin_mother 时没有“说明缺勤原因”选项;有则出现', () => {
  const s = atChapter(2, { chenSu: 'together' });
  setT(s, 5, 10);
  use(s, 'laptop');
  assert.ok(!s.modal.choices.some((c) => c.id === 'disclose'));
  G.chooseModal(s, 'cancel');
  s.knows.player.push('s_lin_mother');
  use(s, 'laptop');
  assert.ok(s.modal.choices.some((c) => c.id === 'disclose'));
});

test('第二章:周五晚上聚会,当场指出玩笑,林舒信任上升', () => {
  const s = atChapter(2, { chenSu: 'together' });
  setT(s, 5, 19.6);
  G.advanceMinutes(s, 1);
  use(s, 'party');
  assert.equal(s.modal.tag, 'party');
  const t0 = s.rel.lin.trust;
  G.chooseModal(s, 'callout'); ok(s);
  assert.equal(s.rel.lin.trust, t0 + 2);
  assert.ok(s.flags.c2_party);
  at(s, 'party');
  assert.ok(!G.nearest(s) || G.nearest(s).type !== 'obj' || G.nearest(s).obj.id !== 'party');
});

test('第二章:江黎——强硬追问会被拒绝,尊重步调可以约成', () => {
  const pushy = atChapter(2, { chenSu: 'together' });
  pushy.rel.jiang.close = 4; pushy.rel.jiang.trust = 3;
  setT(pushy, 5, 10);
  talk(pushy, 'jiang', 'hard', 'ask_out');
  assert.ok(pushy.flags.jiang_pressured);
  assert.ok(!pushy.flags.jiang_dated);
  const kind = atChapter(2, { chenSu: 'together' });
  kind.rel.jiang.close = 4; kind.rel.jiang.trust = 3;
  setT(kind, 5, 10);
  talk(kind, 'jiang', 'frank', 'ask_out');
  assert.ok(kind.flags.jiang_dated);
});

test('第二章:天气炎热,睡觉只恢复 80 精力', () => {
  const s = atChapter(2, { chenSu: 'together' });
  s.energy = 0;
  setT(s, 1, 21);
  use(s, 'bed');
  assert.equal(s.day, 2);
  assert.equal(s.energy, 80);
});

/* ---------------- 第三章 ---------------- */
test('第三章:联名信需先起草;签名人数达标则降到 15%', () => {
  const s = atChapter(3, { chenSu: 'together' });
  for (const id of ['lin', 'jiang']) { s.rel[id].trust = 3; s.rel[id].close = 3; }
  setT(s, 3, 10);
  talk(s, 'lin', 'gentle', 'sign');
  assert.ok(!s.flags.c3_sign_lin, '没起草不能签');
  use(s, 'laptop'); ok(s);
  assert.ok(s.flags.c3_sign_you);
  talk(s, 'lin', 'gentle', 'sign');
  talk(s, 'jiang', 'gentle', 'sign');
  assert.ok(s.flags.c3_sign_lin && s.flags.c3_sign_jiang);
  runUntil(s, 6, 9);
  assert.equal(s.flags.c3_result, 'win');
  assert.equal(s.money, 5000 - 900);
});

test('第三章:没人签名则涨 40%', () => {
  const s = atChapter(3, { chenSu: 'together' });
  runUntil(s, 6, 9);
  assert.equal(s.flags.c3_result, 'lose');
  assert.equal(s.money, 5000 - 2400);
});

test('第三章:接受代理人交易,拿到优惠但邻居信任全面下降', () => {
  const s = atChapter(3, { chenSu: 'together' });
  for (const id of ['lin', 'jiang']) s.rel[id].trust = 2;
  setT(s, 2, 10);
  use(s, 'phone');
  assert.equal(s.modal.tag, 'agent');
  G.chooseModal(s, 'more');
  assert.ok(s.knows.player.includes('s_zhou_sale'));
  ok(s);
  use(s, 'phone');
  assert.ok(!s.modal.choices.some((c) => c.id === 'more'));
  G.chooseModal(s, 'accept'); ok(s);
  assert.ok(s.flags.c3_informant);
  runUntil(s, 6, 9);
  assert.equal(s.flags.c3_result, 'informant');
  assert.equal(s.rel.lin.trust, 0);
  assert.equal(s.money, 5800);
});

test('第三章:失业的林舒若没人帮,会在周六决定搬走;借钱可以留下她', () => {
  const a = atChapter(3, { chenSu: 'together', lin_unemployed: true });
  runUntil(a, 6, 12.1);
  assert.ok(a.flags.c3_lin_leaving);
  const b = atChapter(3, { chenSu: 'together', lin_unemployed: true });
  b.rel.lin.trust = 3;
  setT(b, 3, 12);
  talk(b, 'lin', 'gentle', 'worry');
  assert.ok(b.flags.c3_lent_lin);
  assert.equal(b.money, 3500);
  runUntil(b, 6, 12.1);
  assert.ok(!b.flags.c3_lin_leaving);
});

test('第三章:亲密边界——先询问会得到许可,不问直接靠近会被推开', () => {
  const mk = () => { const s = atChapter(3, { chenSu: 'together' }); s.rel.jiang.close = 5; s.rel.jiang.trust = 3; setT(s, 6, 21); return s; };
  const asked = mk();
  talk(asked, 'jiang', 'gentle', 'moment');
  assert.equal(asked.flags.c3_moment, 'yes');
  const pushed = mk();
  talk(pushed, 'jiang', 'hard', 'moment');
  assert.equal(pushed.flags.c3_moment, 'pushed');
  assert.equal(pushed.rel.jiang.trust, 0);
});

test('第三章:周日对江黎的未来谈话:强硬逼答案则分开', () => {
  const s = atChapter(3, { chenSu: 'together' });
  s.rel.jiang.close = 5; s.rel.jiang.trust = 3;
  setT(s, 7, 12);
  talk(s, 'jiang', 'hard', 'future');
  assert.equal(s.flags.c3_jiang_state, 'apart');
  const s2 = atChapter(3, { chenSu: 'together' });
  s2.rel.jiang.close = 5; s2.rel.jiang.trust = 3;
  setT(s2, 7, 12);
  talk(s2, 'jiang', 'frank', 'future');
  assert.equal(s2.flags.c3_jiang_state, 'together');
});

/* ---------------- 第四章 ---------------- */
test('第四章:父母电话在约定日响起,三通电话都有后果', () => {
  const s = atChapter(4, { chenSu: 'together' });
  runUntil(s, 2, 20.1);
  assert.equal(s.flags.c4_ring, 2);
  use(s, 'phone');
  assert.equal(s.modal.tag, 'call1');
  G.chooseModal(s, 'lie'); ok(s);
  assert.ok(s.flags.c4_lie_parent);
  assert.equal(s.values.honesty, -2);
  runUntil(s, 7, 12.1);
  use(s, 'phone');
  G.chooseModal(s, 'stay'); ok(s);
  assert.equal(s.flags.c4_home, 'stay');
  assert.equal(s.flags.parent_mood, -1);
});

test('第四章:不住在楼里的人要靠电话邀请;信任不够会被婉拒', () => {
  const s = atChapter(4, { chenSu: 'together', ma_unemployed: true });
  s.rel.chen.trust = 3; s.rel.ma.trust = -2;
  use(s, 'phone');
  assert.equal(s.modal.tag, 'invite');
  G.chooseModal(s, 'chen'); ok(s);
  assert.ok(s.flags.c4_invite_chen && s.flags.c4_invite_su);
  use(s, 'phone');
  G.chooseModal(s, 'ma'); ok(s);
  assert.ok(s.flags.c4_declined_ma && !s.flags.c4_invite_ma);
});

test('第四章:完整年夜饭——采购、备菜、邀请、三段选择', () => {
  const s = atChapter(4, { chenSu: 'together', c3_jiang_state: 'together' });
  s.rel.jiang.close = 5; s.rel.jiang.trust = 3; s.rel.lin.trust = 2;
  setT(s, 4, 10);
  talk(s, 'jiang', 'gentle', 'invite');
  talk(s, 'lin', 'gentle', 'invite');
  assert.ok(s.flags.c4_invite_jiang && s.flags.c4_invite_lin);
  use(s, 'market'); ok(s);
  assert.ok(s.flags.c4_shop);
  setT(s, 6, 15);
  use(s, 'feast'); ok(s);
  assert.ok(s.flags.c4_cook);
  runUntil(s, 6, 19.1);
  assert.equal(G.npcLoc(s, 'jiang') === 'kitchen' || s.npcs.jiang.path.length > 0, true);
  use(s, 'table');
  assert.equal(s.modal.tag, 'dinner_a');
  G.chooseModal(s, 'warm');
  assert.equal(s.modal.tag, 'dinner_b');
  G.chooseModal(s, 'wish_real');
  assert.equal(s.modal.tag, 'dinner_c');
  assert.ok(s.modal.choices.some((c) => c.id === 'intro_ask'));
  const t0 = s.rel.jiang.trust;
  G.chooseModal(s, 'intro_ask'); ok(s);
  assert.equal(s.flags.c4_dinner, true);
  assert.equal(s.flags.c4_intro, 'asked');
  assert.ok(s.rel.jiang.trust > t0);
});

test('第四章:冲突分支——对林舒的亏欠会在饭桌上摆出来', () => {
  const s = atChapter(4, { chenSu: 'together', broke_promise: true, c2_cut: 'lin', c4_invite_lin: true });
  setT(s, 6, 19.2);
  use(s, 'table');
  G.chooseModal(s, 'warm');
  assert.equal(s.modal.tag, 'dinner_b');
  assert.ok(s.modal.choices.some((c) => c.id === 'lin_apologize'));
  G.chooseModal(s, 'lin_apologize');
  assert.equal(s.flags.c4_lin_resolved, 'apology');
});

test('第四章:不介绍就当对象——被江黎记住', () => {
  const s = atChapter(4, { chenSu: 'together', c3_jiang_state: 'slow', c4_invite_jiang: true });
  s.rel.jiang.trust = 3;
  setT(s, 6, 19.2);
  use(s, 'table');
  G.chooseModal(s, 'skip'); G.chooseModal(s, 'wish_light');
  G.chooseModal(s, 'intro_partner'); ok(s);
  assert.equal(s.flags.c4_intro, 'assumed');
  assert.equal(s.rel.jiang.trust, 1);
});

test('跨章状态:春季的结果决定夏季谁在楼里', () => {
  const together = atChapter(2, { chenSu: 'together' });
  assert.ok(!rosterOf(together).includes('chen') && !rosterOf(together).includes('su'));
  const apart = atChapter(2, { chenSu: 'apart' });
  assert.ok(rosterOf(apart).includes('chen') && !rosterOf(apart).includes('su'));
  const dist = atChapter(2, { chenSu: 'distance' });
  assert.ok(rosterOf(dist).includes('su'));
});

test('章节切换会重置每章状态但保留跨章状态', () => {
  const s = G.newGame();
  s.progress = 50; s.flags.promoted = true; s.values.care = 3; s.money = 7777;
  s.flags.key_day = 3;
  s.used.foo = true;
  G.startChapter(s, 2);
  assert.equal(s.chapter, 2);
  assert.equal(s.progress, 0);
  assert.equal(s.day, 1);
  assert.equal(s.flags.key_day, undefined);
  assert.deepEqual(s.used, {});
  assert.equal(s.flags.promoted, true);
  assert.equal(s.values.care, 3);
  assert.equal(s.money, 7777);
});

test('存档保留章节与金钱', () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const s = atChapter(3, { chenSu: 'apart' });
  s.money = 4321;
  G.save(s);
  const l = G.load();
  assert.equal(l.chapter, 3);
  assert.equal(l.money, 4321);
  assert.equal(l.flags.chenSu, 'apart');
  delete globalThis.localStorage;
});

test('完整一年:善意路线与自利路线的全年结局不同', () => {
  const play = (steps) => {
    const s = G.newGame();
    s.flags.jiang_pron = '他';
    steps(s);
    let g = 0;
    while (s.mode !== 'ended' && g++ < 200000) {
      if (s.modal?.kind === 'chapter') G.chooseModal(s, 'next');
      else if (s.mode === 'modal') G.chooseModal(s, 'ok');
      else G.advanceMinutes(s, 30);
    }
    return s;
  };
  const good = play((s) => { s.flags.promoted = true; s.flags.chenSu = 'together'; s.rel.lin.trust = 4; s.flags.c3_jiang_state = 'together'; s.flags.c3_result = 'win'; s.flags.c4_invite_jiang = true; s.flags.c4_invite_lin = true; });
  const bad = play((s) => { s.flags.chenSu = 'apart'; s.flags.c3_informant = true; s.flags.c3_jiang_state = 'apart'; s.flags.sabotaged = true; });
  assert.notEqual(good.ending.title, bad.ending.title);
  const gj = good.ending.sections.find((x) => x.title === '江黎').text;
  const bj = bad.ending.sections.find((x) => x.title === '江黎').text;
  assert.notEqual(gj, bj);
  assert.ok(gj.includes('他'), '代词应使用玩家选择的“他”');
});

/* ---------------- 点击寻路 ---------------- */
test('点击寻路:帧间隔极短也不会把路径判为卡住', () => {
  const s = G.newGame();
  s.player.path = G.planPlayerPath(s, 300, 294);
  for (let i = 0; i < 50; i++) G.walkPath(s, 0.00005);
  assert.ok(s.player.path.length > 0);
  for (let i = 0; i < 400 && s.player.path.length; i++) G.walkPath(s, 0.016);
  assert.equal(G.playerLoc(s), 'hall');
  assert.ok(Math.hypot(s.player.x - 300, s.player.y - 294) < 2);
});

test('点击寻路:能从家里走到厨房;锁着的房间停在门外', () => {
  const s = G.newGame();
  s.player.path = G.planPlayerPath(s, 150, 420);
  for (let i = 0; i < 600 && s.player.path.length; i++) G.walkPath(s, 0.016);
  assert.equal(G.playerLoc(s), 'kitchen');
  s.day = 3; s.minute = 16 * 60; G.advanceMinutes(s, 40);
  assert.ok(G.isLocked(s, 'lin'));
  s.player.path = G.planPlayerPath(s, 400, 100);
  for (let i = 0; i < 600 && s.player.path.length; i++) G.walkPath(s, 0.016);
  assert.equal(G.playerLoc(s), 'hall');
});

test('点选:entityAt 能点中人物和物件', () => {
  const s = G.newGame();
  const n = s.npcs.zhou; n.visible = true; n.x = 300; n.y = 280;
  assert.deepEqual(G.entityAt(s, 300, 274), { type: 'npc', id: 'zhou' });
  const bed = G.entityAt(s, 70, 70);
  assert.equal(bed.type, 'obj');
  assert.equal(bed.obj.id, 'bed');
  assert.equal(G.entityAt(s, 600, 450), null);
});

test('对话反馈:关系变化和得知的秘密会显示在对话里', () => {
  const s = G.newGame();
  s.day = 2; s.rel.lin.trust = 2;
  G.openDialogue(s, 'lin');
  G.setTone(s, 'gentle');
  G.say(s, 'tired');
  const sys = s.dlg.lines.find((l) => l && l.sys);
  assert.ok(sys, '应有系统反馈行');
  assert.match(sys.sys, /信任 \+1/);
  assert.match(sys.sys, /林舒母亲住院/);
});

test('存档:章节结算时不存档,避免读档后重复结算', () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const s = G.newGame();
  s.day = 6; s.minute = 22 * 60;
  G.endOfDay(s, true);
  const saved = JSON.parse(store['same-roof-save-v1']);
  assert.equal(saved.day, 7);
  s.minute = 22 * 60;
  G.endOfDay(s, true);
  assert.equal(s.modal.kind, 'chapter');
  G.save(s);
  assert.equal(JSON.parse(store['same-roof-save-v1']).day, 7, '结算界面不应覆盖存档');
  assert.ok(Array.isArray(s.modal.deltas));
  const info = G.saveInfo();
  assert.equal(info.chapter, 1);
  assert.equal(info.day, 7);
  delete globalThis.localStorage;
});

test('每章都有目标清单,且会随进度打勾', () => {
  for (const ch of [1, 2, 3, 4]) {
    const s = atChapter(ch, { chenSu: 'distance' });
    const list = CHAPTERS[ch].tasks(s);
    assert.ok(list.length >= 5, `第 ${ch} 章`);
    for (const t of list) { assert.equal(typeof t.text, 'string'); assert.equal(typeof t.done, 'boolean'); }
  }
  const s = atChapter(3, { chenSu: 'together' });
  assert.equal(CHAPTERS[3].tasks(s)[1].done, false);
  use(s, 'laptop'); ok(s);
  assert.equal(CHAPTERS[3].tasks(s)[1].done, true);
  assert.match(CHAPTERS[3].tasks(s)[2].text, /1\/3/);
});

test('点击寻路:站在门洞里反复重新规划,也能走进房间', () => {
  const s = G.newGame();
  const L = World.LOCS.lin;
  s.player.x = L.cx; s.player.y = 216; // 林舒家门洞
  for (let i = 0; i < 200; i++) {
    if (i % 25 === 0) s.player.path = G.planPlayerPath(s, s.npcs.lin.x, s.npcs.lin.y + 14);
    G.walkPath(s, 0.016);
  }
  assert.equal(G.playerLoc(s), 'lin');
  assert.ok(G.nearest(s) && G.nearest(s).type === 'npc' && G.nearest(s).id === 'lin');
});
