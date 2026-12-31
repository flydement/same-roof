// 第二章起共用的物件和日程骨架。
import { NPC_INFO } from '../shared.js';

export const bed = {
  id: 'bed', loc: 'home', x: 70, y: 80,
  label: () => '睡觉',
  act: (s) => {
    if (s.day === 7 && s.minute < 18.5 * 60) return { title: '床', text: '天还没黑,这一周的事还没完。' };
    if (s.day < 7 && s.minute < 20 * 60) return { title: '床', text: '现在还不困。' };
    return { sleep: true };
  },
};

export const stove = {
  id: 'stove', loc: 'kitchen', x: 100, y: 380,
  label: () => '煮点东西(30 分钟)',
  act: (s, ctx) => {
    const who = ctx.present.filter((id) => ctx.locOf(id) === 'kitchen');
    const key = 'cook_' + s.day;
    const meals = s.used['meal_' + s.day] || 0;
    const gain = meals < 2 ? 15 : 0;
    if (who.length && !s.used[key + who[0]]) {
      const id = who[0];
      return {
        title: '厨房',
        text: `你煮了一锅面。${NPC_INFO[id].name}端着碗坐到你旁边,两人聊了点无关紧要的事,气氛放松下来。`,
        fx: { time: 30, npc: id, close: 1, trust: 1, usedKey: key + id, energy: gain, meal: true },
      };
    }
    return {
      title: '厨房',
      text: gain ? '你煮了一碗面,安安静静吃完。' : '你今天已经吃过两顿了,没什么胃口。',
      fx: { time: 30, energy: gain, meal: true },
    };
  },
};

export const sill = {
  id: 'sill', loc: 'stair', x: 900, y: 420,
  label: () => '在窗边站一会儿',
  act: () => ({ title: '窗边', text: '窗外是对街的灯光。你想了想这段时间发生的事。', fx: { time: 20, energy: 5 } }),
};

/** 居民的日常骨架。chapter 里按需覆盖。 */
export function baseSchedule(id, s) {
  const h = s.minute / 60;
  const between = (a, b) => h >= a && h < b;
  switch (id) {
    case 'lin':
      return between(8, 8.5) || between(12, 12.7) || between(19, 19.5) ? 'kitchen' : 'lin';
    case 'chen':
      return between(18.5, 19.5) ? 'kitchen' : 'chen';
    case 'zhou':
      if (between(7, 9) || between(18, 19.5)) return 'hall';
      return between(12, 12.7) ? 'kitchen' : 'zhou';
    case 'jiang':
      return between(12, 12.7) ? 'kitchen' : 'stair';
    case 'ma':
      return s.day <= 5 && (between(12, 12.7) || between(19, 19.8)) ? (between(12, 12.7) ? 'kitchen' : 'hall') : 'out';
    default:
      return 'out';
  }
}

/** 卧室桌面一类的「翻看」物件工厂已在第一章定义;后续章节只保留不涉及隐私的物件。 */
export const nobody = (ctx, id) => !ctx.present.includes(id);
