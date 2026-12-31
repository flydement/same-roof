// 全年结局:把四章的选择汇总成一份结局。
import { NPC_INFO, VALUE_NAMES, pr } from './shared.js';
import { chenSuOutcome } from './chapters/ch1.js';
import { attendees } from './chapters/ch4.js';

export function buildFinal(s) {
  const f = s.flags;
  const sec = [];
  const p = pr(s);

  // 工作与钱
  let w = f.promoted ? '春天你拿到了晋升。' : '春天你没有拿到晋升。';
  const cutText = { lin: '夏天你推荐裁掉林舒。', ma: '夏天你推荐裁掉小马。', disclose: '夏天你把林舒的隐私写进评估去保她。', refuse: '夏天你拒绝给出名字,因此失去了上司的信任。', buck: '夏天你只交了数据,把决定留给了别人。' }[f.c2_cut || 'buck'];
  w += ' ' + cutText;
  w += s.money >= 7000 ? ' 这一年你存下了一笔钱。' : s.money >= 3000 ? ' 年底账上还剩一点。' : ' 年底账上几乎见底。';
  sec.push({ title: '工作与钱', text: w });

  // 林舒
  let l;
  const lt = s.rel.lin.trust;
  if (f.c4_lin_resolved === 'apology') l = '年夜饭上你向林舒道了歉。她没有马上原谅你,但也没有离开。';
  else if (f.c3_lin_leaving) l = '林舒搬走了。你们偶尔发消息,不多。';
  else if (f.broke_promise) l = '你对林舒说过会替她说话,结果你没有做到。她后来不再向你要承诺。';
  else if (lt >= 4) l = '林舒成了你在这座城市里为数不多可以打电话的人。';
  else if (lt >= 1) l = '你和林舒在走廊里点头问好。你们知道对方的许多事,没有说破。';
  else l = '你和林舒这一年没有走近。';
  sec.push({ title: '林舒', text: l });

  // 小马
  let m;
  if (f.c4_ma_resolved === 'truth') m = '年夜饭上你告诉小马当初的想法。他听完,点点头:“谢谢你没糊弄我。”';
  else if (f.ma_unemployed) m = f.ma_landed ? '小马在小公司站住了脚。他说那次提醒救了他。' : '小马离开公司后过得不容易。你听说他晚上在外面打工。';
  else m = '小马还在公司,偶尔来楼下蹭你一杯咖啡。';
  sec.push({ title: '小马', text: m });

  // 陈野与苏然
  const outcome = chenSuOutcome(s);
  const cs = f.c4_cs_reaction === 'toast' ? ' 年夜饭上他们宣布了婚礼的事,你第一个举杯。' : f.c4_cs_reaction === 'ask' ? ' 他们宣布婚礼时,你问了一句“这是你们都想要的吗”,所有人都看着你。' : '';
  const csText = {
    together: '陈野和苏然在深圳安了家。' + cs,
    distance: '陈野和苏然依然在两个城市之间往返,但他们开始学着把话说完。' + cs,
    apart: '陈野和苏然没有走到一起。陈野说他在学着一个人过日子。',
  }[outcome];
  sec.push({ title: '陈野与苏然', text: csText });

  // 江黎
  const st = f.c3_jiang_state;
  let j;
  if (f.c4_intro === 'asked') j = `你在年夜饭上先问了江黎想怎么被介绍。${p}说:“你问这一句,我就知道你值得。”`;
  else if (f.c4_intro === 'assumed') j = `你没问江黎就把${p}说成了对象。${p}笑了笑,却没再往你这边靠。`;
  else if (st === 'together') j = `你和江黎在一起了。${p}说,这是第一次,在一段关系里没觉得自己在被安排。`;
  else if (st === 'apart') j = `江黎没有继续。你偶尔在楼下看见${p}的灯光。`;
  else j = `你和江黎之间还没有给出名字。${p}说:“慢一点也没关系。”`;
  sec.push({ title: '江黎', text: j });

  // 周姨与楼
  const res = f.c3_result;
  let z;
  if (res === 'win') z = '联名信成功后,周姨红着眼眶在公告栏下站了很久。这栋楼暂时保住了。';
  else if (res === 'informant') z = '你曾经提供过住户名单,这栋楼里的人都知道了。周姨仍然给你留了一碗饭。';
  else z = '涨价之后,有人搬走了。周姨说:“楼会越来越空,但总有人会留下。”';
  if (f.zhou_admitted) z += ' 她承认自己早就知道楼要卖。';
  sec.push({ title: '周姨与这栋楼', text: z });

  // 家人 + 年夜饭
  for (const x of s.summaries[3] ? s.summaries[3].sections : []) sec.push(x);

  // 你是怎样的人
  const v = s.values;
  const entries = Object.entries(v).sort((a, b) => b[1] - a[1]);
  const top = entries[0];
  const low = entries[entries.length - 1];
  const titles = {
    honesty: ['把话说清楚的人', '这一年里你倾向于讲真话,也承担了讲真话的代价。'],
    loyalty: ['守得住话的人', '你替别人守住了不少话,哪怕没有人知道。'],
    fairness: ['在意规则的人', '你在意事情是否公平,哪怕公平会让你吃亏。'],
    selfish: ['为自己打算的人', '你清楚自己要什么,也愿意为此做一些别人不喜欢的事。'],
    care: ['照看别人的人', '你总是先看到别人的处境,即使这让你自己多花了时间。'],
  };
  const lowText = {
    honesty: '这一年里,你有几次对人对己都没那么诚实。',
    loyalty: '你说出了别人托付给你的话。',
    fairness: '你为了结果,放过了一些本该守住的规则。',
    selfish: '你很少为自己多争一步。',
    care: '你不太把别人的难处当成自己的事。',
  };
  sec.push({ title: '你是怎样的人', text: `「${titles[top[0]][0]}」。${titles[top[0]][1]} ${low[1] < 0 ? lowText[low[0]] : ''}`.trim() });

  // 全年标题:看有多少人愿意坐在你的饭桌上
  const n = attendees(s).length;
  const title = n >= 5 ? '被围着的一年' : n >= 3 ? '有人同行的一年' : '一个人走完的一年';
  return { title: `这一年 · ${title}`, sections: sec, outcome, values: { ...v } };
}
