// 数据门面:按当前章节分发日程、话题、物件;其余常量来自 shared.js。
import { NPC_INFO, SECRETS, has, pick } from './shared.js';
import ch1 from './chapters/ch1.js';
import ch2 from './chapters/ch2.js';
import ch3 from './chapters/ch3.js';
import ch4 from './chapters/ch4.js';

export { NPC_INFO, NPC_IDS, VALUE_NAMES, SECRETS, TONES, DAY_NAMES } from './shared.js';
export { chenSuOutcome } from './chapters/ch1.js';

export const CHAPTERS = [null, ch1, ch2, ch3, ch4];
export const chapterOf = (s) => CHAPTERS[s.chapter];
export const rosterOf = (s) => {
  const r = chapterOf(s).roster;
  return typeof r === 'function' ? r(s) : r;
};

/** 此刻 NPC 应在的位置;不在本章名单里返回 'out'。 */
export function schedule(id, s) {
  if (!rosterOf(s).includes(id)) return 'out';
  return chapterOf(s).schedule(id, s);
}

export const objectsOf = (s) => chapterOf(s).objects;

/** 当前可用的话题列表。含「把秘密告诉周姨」这类动态话题。 */
export function topicsFor(s, npcId) {
  const list = (chapterOf(s).topics[npcId] || []).filter((tp) => !tp.cond || tp.cond(s));
  const out = list.map((tp) => ({ id: tp.id, label: tp.label }));
  if (npcId === 'zhou') {
    for (const id of s.knows.player) {
      const sec = SECRETS[id];
      if (sec && sec.subject !== 'zhou' && !has(s, 'zhou', id) && !s.told.includes(id)) {
        out.push({ id: 'tell_' + id, label: `把「${sec.title}」告诉周姨` });
      }
    }
  }
  if (npcId === 'lin' && has(s, 'player', 's_lin_mother') && !s.flags.lin_told_mother && !s.flags.lin_found) {
    out.push({ id: 'admit_mother', label: '告诉她你已经知道她母亲的事' });
  }
  return out;
}

export function runTopic(s, npcId, topicId, tone) {
  if (topicId.startsWith('tell_')) {
    const id = topicId.slice(5);
    return [
      '周姨听得津津有味:“哎哟,真可怜……”她眼里闪着光。你很清楚,这件事不会只停在这间屋里。',
      { close: 2, trust: 1, tell: [id], v: { loyalty: -2 } },
    ];
  }
  if (topicId === 'admit_mother') {
    return pick(tone, {
      gentle: ['“我是无意中知道的。”你说。她愣了很久,轻轻点头:“……别说出去。”', { trust: 1, close: 1, flags: { lin_told_mother: true }, v: { honesty: 1, care: 1 } }],
      frank: ['“我知道你母亲住院的事。我是偷偷知道的,对不起。”她看着你,像是第一次认真看你。', { trust: 1, flags: { lin_told_mother: true }, v: { honesty: 2 } }],
      hard: ['“你瞒得挺紧。”她脸色变了:“你从哪儿知道的?”', { trust: -2, flags: { lin_told_mother: true } }],
    }, '林舒');
  }
  const tp = (chapterOf(s).topics[npcId] || []).find((x) => x.id === topicId);
  if (!tp) return ['……', {}];
  return tp.run(s, tone);
}

export function openingLine(s, npcId) {
  const tr = s.rel[npcId].trust;
  const mood = tr <= -1 ? '警惕' : tr <= 1 ? '客气' : tr <= 3 ? '放松' : '亲近';
  return `${NPC_INFO[npcId].name}看向你。(${mood})`;
}

export function moodLabel(s, npcId) {
  const r = s.rel[npcId];
  const m = r.trust <= -1 ? '冷淡' : r.trust <= 1 ? '客气' : r.trust <= 3 ? '信任' : '亲近';
  return r.debt > 0 ? `${m} · 你欠对方一个人情` : m;
}
