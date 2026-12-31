import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/game.js';
import * as World from '../src/world.js';
import { NPC_IDS, schedule, topicsFor, runTopic, TONES, CHAPTERS } from '../src/data.js';

const OBJECTS = CHAPTERS[1].objects;
/** 把当前章节推进到结束(不处理弹窗)。 */
function endChapter(s, step = 30) { const c = s.chapter; let g = 0; while (s.chapter === c && s.mode !== 'ended' && s.modal?.kind !== 'chapter' && g++ < 100000) G.advanceMinutes(s, step); }

const press = (s, ...ids) => ids.forEach((id) => G.say(s, id));
function talk(s, npc, tone, ...topics) {
  G.openDialogue(s, npc);
  G.setTone(s, tone);
  for (const t of topics) G.say(s, t);
  G.endDialogue(s);
}
function submit1(s, choice) { s.mode = 'modal'; s.modal = { kind: 'choice', tag: 'submit', choices: [] }; G.chooseModal(s, choice); G.chooseModal(s, 'ok'); }
function goto(s, x, y) { s.player.x = x; s.player.y = y; }
function setTime(s, day, h) { s.day = day; s.minute = h * 60; }

test('新游戏:玩家在家,NPC 按日程就位', () => {
  const s = G.newGame();
  assert.equal(G.playerLoc(s), 'home');
  for (const id of NPC_IDS) {
    const want = schedule(id, s);
    assert.equal(G.npcLoc(s, id), want === 'out' ? 'out' : want, id);
  }
});

test('NPC 会按日程走到目标位置,不穿墙', () => {
  const s = G.newGame();
  let bad = 0;
  for (let step = 0; step < 6 * 24 * 60 / 5 && s.day === 1; step++) {
    G.advanceMinutes(s, 5);
    for (const id of NPC_IDS) {
      const n = s.npcs[id];
      if (n.visible && !World.canStand(n.x, n.y, null)) bad++;
    }
  }
  assert.equal(bad, 0);
});

test('NPC 在日程稳定一段时间后物理位置与日程一致', () => {
  const s = G.newGame();
  const checks = [[1, 10.5], [1, 15], [2, 11], [3, 16], [4, 15.5], [5, 13], [6, 14]];
  for (const [d, h] of checks) {
    const s2 = G.newGame();
    // 快进到目标时间前 90 分钟,再走完
    while (s2.day < d || s2.minute < h * 60) G.advanceMinutes(s2, 10);
    for (const id of NPC_IDS) {
      const want = schedule(id, s2);
      // 目标时间前 30 分钟内也应是同一位置才检查
      s2.minute -= 30; const earlier = schedule(id, s2); s2.minute += 30;
      if (want !== earlier) continue;
      assert.equal(G.npcLoc(s2, id) === 'hall' ? 'hall' : G.npcLoc(s2, id), want, `${id} d${d} h${h}`);
    }
  }
});

test('房主不在时上锁,借钥匙当天可进', () => {
  const s = G.newGame();
  setTime(s, 3, 16); // 林舒外出
  G.advanceMinutes(s, 40);
  assert.equal(G.npcLoc(s, 'lin'), 'out');
  assert.ok(G.isLocked(s, 'lin'));
  s.flags.key_day = 3;
  assert.ok(!G.isLocked(s, 'lin'));
  s.flags.key_day = 2;
  assert.ok(G.isLocked(s, 'lin'));
});

test('玩家被锁的门挡住,拿钥匙后能进去', () => {
  const s = G.newGame();
  setTime(s, 3, 16);
  G.advanceMinutes(s, 40);
  const d = World.LOCS.lin;
  goto(s, d.cx, 250);
  for (let i = 0; i < 200; i++) G.movePlayer(s, 0, -1, 0.02);
  assert.notEqual(G.playerLoc(s), 'lin');
  s.flags.key_day = 3;
  for (let i = 0; i < 200; i++) G.movePlayer(s, 0, -1, 0.02);
  assert.equal(G.playerLoc(s), 'lin');
});

test('所有话题 x 所有语气都能运行并返回文本', () => {
  const states = [];
  const base = G.newGame();
  states.push(base);
  const rich = G.newGame();
  rich.day = 5;
  rich.progress = 60;
  rich.knows.player = ['s_lin_mother', 's_chen_offer', 's_chen_fear'];
  rich.flags = { lin_told_mother: true, promoResultSeen: true, promoted: true, lin_found: false, lin_suspects: true, chen_suspects: true };
  for (const k of Object.keys(rich.rel)) rich.rel[k].trust = 3;
  states.push(rich);
  const lowTrust = G.newGame();
  lowTrust.day = 6;
  lowTrust.flags = { lin_found: true, promoResultSeen: true, sabotaged: true };
  states.push(lowTrust);
  let n = 0;
  for (const s of states) {
    for (const npc of NPC_IDS) {
      for (const tp of topicsFor(s, npc)) {
        for (const tone of Object.keys(TONES)) {
          const [text, fx] = runTopic(s, npc, tp.id, tone);
          assert.equal(typeof text, 'string');
          assert.ok(text.length > 3, `${npc}.${tp.id}.${tone}`);
          assert.equal(typeof fx, 'object');
          n++;
        }
      }
    }
  }
  assert.ok(n > 100);
});

test('对话:同一话题当天只能用一次,并推进时间', () => {
  const s = G.newGame();
  setTime(s, 1, 10);
  G.openDialogue(s, 'zhou');
  const t0 = s.minute;
  G.say(s, 'greet');
  assert.ok(s.minute > t0);
  const t1 = s.minute;
  G.say(s, 'greet');
  assert.equal(s.minute, t1);
});

test('信任门槛:低信任时不会得知秘密', () => {
  const s = G.newGame();
  s.day = 2;
  talk(s, 'lin', 'gentle', 'tired');
  assert.ok(!G.know(s, 'player', 's_lin_mother'));
  const s2 = G.newGame();
  s2.day = 2;
  s2.rel.lin.trust = 2;
  talk(s2, 'lin', 'gentle', 'tired');
  assert.ok(G.know(s2, 'player', 's_lin_mother'));
});

test('偷听:只有在对的时间才得知秘密', () => {
  const s = G.newGame();
  setTime(s, 2, 21.2);
  goto(s, World.LOCS.lin.cx, 250);
  G.interact(s);
  assert.ok(G.know(s, 'player', 's_lin_mother'));
  const s2 = G.newGame();
  setTime(s2, 4, 21.2);
  goto(s2, World.LOCS.lin.cx, 250);
  G.interact(s2);
  assert.ok(!G.know(s2, 'player', 's_lin_mother'));
});

test('周姨传话:秘密过夜扩散,当事人信任下降', () => {
  const s = G.newGame();
  setTime(s, 2, 10);
  s.knows.player.push('s_lin_mother');
  s.rel.lin.trust = 2;
  talk(s, 'zhou', 'gentle', 'tell_s_lin_mother');
  assert.deepEqual(s.told, ['s_lin_mother']);
  G.endOfDay(s, true);
  assert.ok(G.know(s, 'chen', 's_lin_mother'));
  assert.ok(G.know(s, 'zhou', 's_lin_mother'));
  assert.equal(s.rel.lin.trust, 0);
  assert.ok(s.flags.exposed_lin);
});

test('翻抽屉:房主在场不能翻,不在场才能,次日被发现信任下降', () => {
  const s = G.newGame();
  setTime(s, 3, 16);
  G.advanceMinutes(s, 40);
  s.flags.key_day = 3;
  const desk = OBJECTS.find((o) => o.id === 'desk_lin');
  goto(s, desk.x, desk.y);
  G.interact(s);
  assert.ok(G.know(s, 'player', 's_lin_mother'));
  assert.ok(s.flags.searched_lin);
  G.chooseModal(s, 'ok');
  G.endOfDay(s, true);
  assert.ok(s.flags.lin_suspects);
  assert.equal(s.rel.lin.trust, -2);
});

test('工作推进完成度,第五天出现提交菜单', () => {
  const s = G.newGame();
  const lap = OBJECTS.find((o) => o.id === 'laptop');
  goto(s, lap.x, lap.y);
  G.interact(s);
  assert.equal(s.progress, G.workGain(0));
  G.chooseModal(s, 'ok');
  setTime(s, 5, 10);
  G.interact(s);
  assert.equal(s.modal.tag, 'laptop');
  G.chooseModal(s, 'submit');
  assert.equal(s.modal.tag, 'submit');
  assert.ok(s.modal.choices.some((c) => c.id === 'plain'));
  assert.ok(!s.modal.choices.some((c) => c.id === 'sabotage'));
});

test('截止时间到自动提交;周六公布结果', () => {
  const s = G.newGame();
  s.progress = 90;
  while (!(s.day === 6 && s.minute > 8 * 60 + 1)) G.advanceMinutes(s, 10);
  assert.ok(s.flags.submitted);
  assert.equal(s.flags.promoted, true);
  const s2 = G.newGame();
  s2.progress = 20;
  while (!(s2.day === 6 && s2.minute > 8 * 60 + 1)) G.advanceMinutes(s2, 10);
  assert.equal(s2.flags.promoted, false);
});

test('举报附言:林舒掉分,周六中午发现', () => {
  const s = G.newGame();
  s.progress = 66;
  s.knows.player.push('s_lin_mother');
  submit1(s, 'sabotage');
  while (!(s.day === 6 && s.minute > 12 * 60 + 1)) G.advanceMinutes(s, 10);
  assert.ok(s.flags.promoted);
  assert.ok(s.flags.lin_found);
  assert.equal(s.rel.lin.trust, -3);
  assert.ok(topicsFor(s, 'lin').some((t) => t.id === 'apology'));
});

test('一周空转:游戏能走到结局,且不抛错', () => {
  const s = G.newGame();
  let guard = 0;
  while (s.mode !== 'ended' && guard++ < 100000) {
    if (s.modal?.kind === 'chapter') G.chooseModal(s, 'next');
    else if (s.mode === 'modal') G.chooseModal(s, 'ok');
    else G.advanceMinutes(s, 30);
  }
  assert.equal(s.mode, 'ended');
  assert.ok(s.ending.sections.length >= 8);
  for (const sec of s.ending.sections) assert.ok(sec.text.length > 5);
});

test('实时 tick 与 advanceMinutes 同步推进', () => {
  const s = G.newGame();
  const t0 = s.minute;
  for (let i = 0; i < 100; i++) G.tick(s, 0.1);
  assert.equal(s.minute - t0, Math.floor(10 / G.SEC_PER_MIN));
});

test('存档读档保留关键状态', () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const s = G.newGame();
  s.progress = 40;
  s.knows.player.push('s_chen_offer');
  s.rel.chen.trust = 3;
  s.values.care = 2;
  G.endOfDay(s, true);
  assert.ok(G.hasSave());
  const l = G.load();
  assert.equal(l.day, 2);
  assert.equal(l.progress, 40);
  assert.equal(l.rel.chen.trust, 3);
  assert.deepEqual(l.knows.player, ['s_chen_offer']);
  delete globalThis.localStorage;
});

test('完整路线:温和善意路线与自利路线给出不同结局文本', () => {
  const kind = G.newGame();
  kind.progress = 55;
  kind.rel.lin.trust = 4;
  kind.flags.chen_leaning_go = true;
  kind.flags.su_knows_fear = true;
  kind.knows.player.push('s_lin_mother');
  submit1(kind, 'help');
  endChapter(kind);
  const mean = G.newGame();
  mean.progress = 80;
  mean.knows.player.push('s_lin_mother');
  mean.flags.pushed_su_stay = true;
  submit1(mean, 'sabotage');
  endChapter(mean);
  assert.notEqual(kind.summaries[0].sections[0].text, mean.summaries[0].sections[0].text);
  assert.equal(kind.flags.chenSu, 'together');
  assert.notEqual(mean.flags.chenSu, 'together');
});

test('第七天 18:30 后可以上床结束这一章', () => {
  const s = G.newGame();
  setTime(s, 7, 18.6);
  const bed = OBJECTS.find((o) => o.id === 'bed');
  goto(s, bed.x, bed.y);
  G.interact(s);
  assert.equal(s.modal.kind, 'chapter');
  const s2 = G.newGame();
  setTime(s2, 7, 17);
  goto(s2, bed.x, bed.y);
  G.interact(s2);
  assert.equal(s2.mode, 'modal');
});

test('精力:不足时无法工作,吃饭每天最多恢复两次', () => {
  const s = G.newGame();
  const lap = OBJECTS.find((o) => o.id === 'laptop');
  const stove = OBJECTS.find((o) => o.id === 'stove');
  goto(s, lap.x, lap.y);
  s.energy = 10;
  G.interact(s);
  assert.equal(s.progress, 0);
  G.chooseModal(s, 'ok');
  s.energy = 0;
  goto(s, stove.x, stove.y);
  for (let i = 0; i < 3; i++) { G.interact(s); G.chooseModal(s, 'ok'); }
  assert.equal(s.energy, 30);
});

test('只靠工作需要 9 次才能超过林舒,而一天最多约 3 次', () => {
  let p = 0, n = 0;
  while (p <= 65) { p += G.workGain(p); n++; }
  assert.equal(n, 9);
  assert.ok(Math.floor(100 / G.WORK_COST) <= 3);
});

test('真实交互路线:温和对待陈野与苏然,可以走到「一起去」', () => {
  const s = G.newGame();
  setTime(s, 1, 12);
  talk(s, 'chen', 'gentle', 'greet');
  setTime(s, 2, 12); s.day = 2;
  talk(s, 'chen', 'gentle', 'greet', 'housework');
  assert.equal(s.rel.chen.trust >= 2, true);
  talk(s, 'chen', 'gentle', 'couple', 'fear');
  assert.ok(G.know(s, 'player', 's_chen_offer'));
  assert.ok(G.know(s, 'player', 's_chen_fear'));
  talk(s, 'chen', 'gentle', 'advise_go');
  assert.ok(s.flags.chen_leaning_go);
  s.day = 3;
  talk(s, 'su', 'gentle', 'relay');
  assert.ok(s.flags.su_knows_fear);
  s.day = 7; s.minute = 16 * 60;
  talk(s, 'chen', 'gentle', 'send_off');
  endChapter(s);
  assert.equal(s.flags.chenSu, 'together');
});

test('真实交互路线:附和「她该让一让」并劝她留下,不会走到「一起去」', () => {
  const s = G.newGame();
  s.knows.player.push('s_chen_offer');
  talk(s, 'chen', 'gentle', 'side_him');
  s.day = 3;
  talk(s, 'su', 'hard', 'suggest_stay');
  endChapter(s);
  assert.equal(s.flags.chenSu, 'apart');
});

test('偷看草稿获得进度,代价是公平值下降并留下被发现的后果', () => {
  const s = G.newGame();
  setTime(s, 3, 16);
  G.advanceMinutes(s, 40);
  s.flags.key_day = 3;
  const draft = OBJECTS.find((o) => o.id === 'draft_lin');
  goto(s, draft.x, draft.y);
  G.interact(s);
  assert.equal(s.progress, 8);
  assert.equal(s.values.fairness, -2);
  G.chooseModal(s, 'ok');
  G.endOfDay(s, true);
  assert.ok(s.flags.lin_suspects);
});
