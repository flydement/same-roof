// 人物头顶的随口一句:让楼里看起来是活的。不影响任何状态。
import { pr } from './shared.js';

const L = {
  1: {
    lin: ['这一段还要再改……', '咖啡又凉了。', '周五之前,一定要做完。', '(在看手机,眉头皱着)'],
    chen: ['这根线条不对。', '再画最后一张就睡。', '(哼着歌)', '她今天会来吗……'],
    su: ['这楼的灯又闪了。', '晚上吃什么好呢。', '(在回工作消息)', '深圳的天气应该很热吧。'],
    zhou: ['垃圾要分类啊!', '吃了没?', '走廊的灯该换了。', '今年的春天来得早。'],
  },
  2: {
    lin: ['热得睡不着。', '名单……会是我吗。', '(把冰水贴在脸上)', '再撑一撑。'],
    chen: ['这天太热,颜料都干得快。', '空调什么时候修好啊。', '(对着电风扇发呆)'],
    su: ['高铁上一直在开会。', '这次待两天就走。'],
    zhou: ['喝点绿豆汤,解暑。', '小黎在楼上叮叮当当一整天。', '热死人咯。'],
    jiang: ['这块木头不错。', '栏杆还差一截。', '(擦汗)', '天台晚上的风很舒服。'],
    ma: ['前辈们都好厉害。', '这个月又要寄钱回家了。', '冰咖啡续命。', '(在练习汇报)'],
  },
  3: {
    lin: ['涨四成……怎么付得起。', '(在算账)', '妈又问我什么时候回去。'],
    chen: ['梧桐叶落了一地。', '商稿的甲方又改需求。', '(在窗边速写落叶)'],
    su: ['秋天真好。', '他最近话多了一点。'],
    zhou: ['公告不是我写的……', '(叹气)', '这栋楼我看了二十年。'],
    jiang: ['新桌椅快做好了。', '不能就这么把人赶走。', '(在刨木头)'],
    ma: ['夜校的作业好多。', '橘子很甜,尝尝。'],
  },
  4: {
    lin: ['今年回不回家呢。', '(把围巾绕了两圈)', '冷。'],
    chen: ['给你画了张贺卡。', '(往手上呵气)'],
    su: ['深圳不下雪。', '这次是真的要定下来了。'],
    zhou: ['年货备了没?', '暖气片要放水了。', '饺子馅要多放点葱。'],
    jiang: ['给楼里的孩子做了些木头玩具。', '下雪了。', '(把毛毯递给你)'],
    ma: ['新年快乐!', '今年学到了好多。'],
  },
};

/** 带上下文的特殊台词,优先于随机台词。 */
function special(s, id) {
  const f = s.flags;
  const h = s.minute / 60;
  if (id === 'lin' && f.lin_found && !f.lin_apologized) return '……';
  if (id === 'lin' && s.chapter === 1 && s.day === 5 && h >= 18) return '还有几个小时就截止了。';
  if (id === 'jiang' && f.c3_moment === 'pushed') return `(${pr(s)}看见你,往旁边让了一步)`;
  if (id === 'ma' && f.ma_unemployed && s.chapter >= 3) return '(在投简历)';
  if (id === 'zhou' && f.informant_exposed) return '……名单的事,楼里都知道了。';
  if (id === 'chen' && f.chenSu === 'apart' && s.chapter >= 2 && h >= 21) return '(屋里的灯一直亮着)';
  if (s.chapter === 4 && s.day === 6 && h >= 18.5 && h < 22.5) return ['干杯!', '这道菜真香。', '新年快乐!', '再来一碗!'][Math.floor(Math.random() * 4)];
  if (s.chapter === 2 && s.day === 5 && h >= 19.5 && h < 23) return ['凉面真好吃!', '再来一杯!', '这灯串谁挂的?', '天台的风真舒服。'][Math.floor(Math.random() * 4)];
  if (h >= 23) return '(打了个哈欠)';
  return null;
}

/** 两个人在同一处时的对话。 */
const PAIRS = {
  'lin+zhou': [['周姨,早。', '林姑娘,吃了没?']],
  'chen+su': [['你今天几点走?', '晚饭后吧。'], ['这张画送你。', '……谢谢。']],
  'chen+zhou': [['周姨,水管又响了。', '我明天找人看看。']],
  'jiang+zhou': [['姨妈,木料放天台可以吗?', '别挡着晾衣服就行。']],
  'lin+ma': [['小马,报表做完了吗?', '舒姐,我下午拿给你。']],
  'jiang+lin': [['你也睡不着?', '嗯,天太热了。']],
};

export function barkFor(s, id, others = []) {
  const sp = special(s, id);
  if (sp) return { lines: [[id, sp]] };
  for (const o of others) {
    const key = [id, o].sort().join('+');
    const list = PAIRS[key];
    if (list && Math.random() < 0.5) {
      const [a, b] = list[Math.floor(Math.random() * list.length)];
      const first = key.split('+')[0];
      const second = key.split('+')[1];
      return { lines: [[first, a], [second, b]] };
    }
  }
  const list = (L[s.chapter] || {})[id];
  if (!list || !list.length) return null;
  return { lines: [[id, list[Math.floor(Math.random() * list.length)]]] };
}
