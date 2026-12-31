// 各章节共用的常量与小工具(不依赖其他模块,避免循环引用)。

export const NPC_INFO = {
  lin: { name: '林舒', color: '#e07a9a', idx: 0, home: 'lin', desc: () => '你的同事,住隔壁。母亲生病,工作很拼。' },
  chen: { name: '陈野', color: '#6fb0e0', idx: 1, home: 'chen', desc: () => '自由插画师,苏然的伴侣。' },
  su: { name: '苏然', color: '#8fd18f', idx: 2, home: 'chen', desc: () => '工程师,陈野的伴侣。' },
  zhou: { name: '周姨', color: '#e0b45a', idx: 3, home: 'zhou', desc: () => '楼管。什么事都知道一点。' },
  jiang: { name: '江黎', color: '#c79bf2', idx: 4, home: 'stair', desc: (s) => `周姨的外甥${s && s.flags.jiang_pron === '他' ? '' : '女'},做木工和空间设计,夏天搬到天台小屋。` },
  ma: { name: '小马', color: '#f2a65a', idx: 5, home: null, desc: () => '刚入职一年的同事,常来楼里找你请教。' },
};
export const NPC_IDS = Object.keys(NPC_INFO);

export const VALUE_NAMES = { honesty: '诚实', loyalty: '忠诚', fairness: '公平', selfish: '自利', care: '关怀' };

export const SECRETS = {
  s_lin_mother: { subject: 'lin', title: '林舒母亲住院的事' },
  s_chen_offer: { subject: 'chen', title: '苏然拿到深圳工作的事' },
  s_chen_fear: { subject: 'chen', title: '陈野不敢说出口的顾虑' },
  s_ma_debt: { subject: 'ma', title: '小马家里欠债的事' },
  s_jiang_past: { subject: 'jiang', title: '江黎离开上一座城市的原因' },
  s_zhou_sale: { subject: 'zhou', title: '房东要卖楼的消息' },
};

export const TONES = { gentle: '温和', frank: '坦率', avoid: '回避', hard: '强硬' };
export const DAY_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const has = (s, who, id) => s.knows[who].includes(id);

/** 江黎的代词,由玩家开局选择。 */
export const pr = (s) => (s.flags.jiang_pron === '他' ? '他' : '她');

/** 按语气取回应;缺省语气有通用兜底。 */
export function pick(t, m, name) {
  if (m[t]) return m[t];
  if (t === 'avoid') return [`你把话题岔开了。${name}顺着聊了几句无关紧要的事。`, { time: 5 }];
  return [`${name}礼貌地应了一声,没有多说。`, {}];
}
