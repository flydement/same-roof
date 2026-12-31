// 第三章 · 秋 · 加租之周
import { NPC_INFO, SECRETS, pick, has, clamp, pr } from '../shared.js';
import { bed, stove, sill, baseSchedule } from './common.js';

/* ---------------- 名单与日程 ---------------- */
function roster(s) {
  const r = ['lin', 'zhou', 'jiang'];
  if (s.flags.chenSu !== 'together') r.push('chen');
  if (s.flags.chenSu === 'distance') r.push('su');
  if (!s.flags.ma_unemployed) r.push('ma');
  return r;
}

function schedule(id, s) {
  const h = s.minute / 60;
  const between = (a, b) => h >= a && h < b;
  const d = s.day;
  const meeting = d === 3 && between(19, 20.5);
  if (meeting && ['lin', 'zhou', 'jiang', 'chen'].includes(id)) return 'hall';
  if (id === 'lin') {
    if (s.flags.c3_lin_leaving && d === 7) return between(9, 12) ? 'hall' : 'out';
    if ((d === 2 || d === 4) && between(15, 17.5)) return 'out';
    return baseSchedule(id, s);
  }
  if (id === 'su') {
    if (d === 6) return between(10, 19) ? 'chen' : 'out';
    if (d === 7) return between(7, 15) ? 'chen' : 'out';
    return 'out';
  }
  if (id === 'ma') return d <= 5 ? baseSchedule(id, s) : 'out';
  return baseSchedule(id, s);
}

/* ---------------- 辅助 ---------------- */
const sigs = (s) => s.flags.c3_sigs || [];
const sign = (who) => ({ flags: { ['c3_sign_' + who]: true } });
const tenants = (s) => ['lin', ...(rosterHas(s, 'chen') ? ['chen'] : []), 'jiang'];
const rosterHas = (s, id) => roster(s).includes(id);

const NOTICE = '【公告】\n因房东业主变更,本楼租约自 12 月 1 日起统一上调 40%。续租请于本月底前到管理间登记。\n——楼管 周秀兰';

/* ---------------- 话题 ---------------- */
function signTopic(npc, name, need) {
  return {
    id: 'sign', label: `请${name}在联名信上签字`,
    cond: (s) => s.flags.c3_draft && !s.flags['c3_sign_' + npc] && !(npc === 'lin' && s.flags.lin_found),
    run: (s, t) => {
      const tr = s.rel[npc].trust;
      const ok = tr >= need;
      const yes = [`${name}想了想,拿起笔签下了名字。“一起扛,总比一个人扛好。”`, { ...sign(npc), trust: 1, v: { care: 1 } }];
      return pick(t, {
        gentle: ok ? yes : [`“我再想想。”${name}把联名信推了回来。`, { close: 1 }],
        frank: ok ? yes : [`“你让我怎么信你?”${name}说。“先把你自己的事做好。”`, { trust: -1 }],
        hard: [`“你在逼我?”${name}把信放下了。`, { trust: -2 }],
      }, name);
    },
  };
}

const TOPICS = {
  zhou: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“来,秋梨膏。”周姨递来一小罐。她比夏天时瘦了一些。', { trust: 1, close: 1 }],
        frank: ['“公告我看了。周姨,你是怎么想的?”她愣了愣,没有直接答。', { trust: 1 }],
        hard: ['“你们这些人,都只想着自己。”周姨有点生气。', { trust: -1 }],
      }, '周姨'),
    },
    {
      id: 'gossip', label: '打听楼里的事',
      run: (s, t) => {
        if (t === 'hard' || t === 'avoid') return ['周姨摆摆手:“年轻人,别什么都问。”', { time: 5 }];
        const hints = [
          '',
          '“公告贴出来,整层楼都炸了锅。我心里也不是滋味。”',
          '“房东的代理人今天给不少人打电话,说是有‘特别方案’。”',
          '“今晚大家在走廊开会。谁肯站出来,谁就得多担一份。”',
          '“小黎这两天老往楼下跑。她说想把联名信弄得像样一点。”',
          '“明天就得把信交上去了。有些人签了,有些人在观望。”',
          '“结果这几天就有。我老了,想看看这栋楼到底会变成什么样。”',
          '“今年冬天,不知道这楼里还剩几个人。”',
        ];
        return [hints[s.day] || '“今天没什么新鲜事。”', { trust: t === 'gentle' ? 1 : 0, time: 15 }];
      },
    },
    {
      id: 'confront', label: '问她:你是不是早就知道要卖楼',
      cond: (s) => has(s, 'player', 's_zhou_sale') && !s.flags.zhou_admitted,
      run: (s, t) => {
        const tr = s.rel.zhou.trust;
        const admit = ['周姨沉默了很久。“三个月前,房东就跟我说了。他让我别声张,怕大家提前搬走。我……我也想多留几个月。”', { trust: 1, close: 2, flags: { zhou_admitted: true }, v: { honesty: 1 } }];
        return pick(t, {
          gentle: tr >= 2 ? admit : ['“你们别多想。”周姨把话题挡了回去。', {}],
          frank: tr >= 2 ? admit : ['“谁告诉你的?”周姨声音变了。你没有回答。', { trust: -1, flags: { zhou_defensive: true } }],
          hard: ['“你以为我愿意?”周姨红了眼,转身进了屋。', { trust: -2 }],
        }, '周姨');
      },
    },
    {
      id: 'key', label: '借备用钥匙',
      cond: (s) => s.flags.key_day !== s.day,
      run: (s, t) => {
        const tr = s.rel.zhou.trust;
        const give = ['“就一天啊。”她把钥匙塞给你。', { debt: 1, flags: { key_day: s.day } }];
        return pick(t, {
          gentle: tr >= 2 ? give : ['“钥匙可不是谁都能借的。”', {}],
          frank: tr >= 3 ? give : ['“你想进谁家?”她没有借。', { trust: -1 }],
          hard: ['“不行。”', { trust: -1 }],
        }, '周姨');
      },
    },
  ],

  lin: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        if (s.flags.lin_found) return ['林舒看了你一眼,没有说话,把门关上了一半。', {}];
        const jobless = s.flags.lin_unemployed;
        return pick(t, {
          gentle: [jobless ? '林舒穿着居家服,眼下发青。“在投简历。”她说。“你呢?”' : '“公告你看了吗?”林舒靠在门边。“涨四成,我真不知道怎么办。”', { trust: 1, close: 1 }],
          frank: ['“你打算怎么办?”“还没想好。”她看着你。“你呢?你会签联名信吗?”', { trust: 1 }],
          hard: ['“你搬不搬,我无所谓。”林舒转身关了门。', { trust: -1 }],
        }, '林舒');
      },
    },
    {
      id: 'worry', label: '问她怎么了(她看起来有话要说)',
      cond: (s) => s.day >= 3 && !s.flags.c3_lin_asked && !s.flags.lin_found && (s.flags.lin_unemployed || s.rel.lin.trust >= 3),
      run: (s, t) => {
        const f = { c3_lin_asked: true };
        return pick(t, {
          gentle: ['“……我妈下个月要转院,押金要一万五。我手头只有一半。”她很快说。“我不是要你借给我,我只是……没人可说。”你把一千五百元转给她。她没推辞,只是点了点头。', { trust: 2, close: 2, money: -1500, flags: { ...f, c3_lent_lin: true }, v: { care: 2 } }],
          frank: ['“我可以借你五百,再多我也有压力。”你直说。她愣了一下:“……五百就够我撑到月底了。”', { trust: 1, close: 1, money: -500, flags: { ...f, c3_lent_lin: true }, v: { honesty: 1, care: 1 } }],
          hard: ['“钱的事,别找我。”你说。她点头,没有再开口。', { trust: -2, flags: f, v: { selfish: 1 } }],
          avoid: ['你借口有事走开了。她在门口站了很久。', { trust: -1, flags: f }],
        }, '林舒');
      },
    },
    {
      id: 'refer', label: '提出帮她内推一份工作',
      cond: (s) => s.flags.lin_unemployed && s.flags.promoted && !s.flags.c3_lin_referred && !s.flags.lin_found,
      run: (s, t) => pick(t, {
        gentle: ['“你在新部门有个空缺?”她愣住了。“我会好好准备。谢谢你。”', { trust: 2, energy: -10, flags: { c3_lin_referred: true }, v: { care: 2, fairness: 0 } }],
        frank: ['“我不保证能成,但我会推荐你。”你说。她点头:“这样就够了。”', { trust: 1, energy: -10, flags: { c3_lin_referred: true }, v: { honesty: 1, care: 1 } }],
      }, '林舒'),
    },
    signTopic('lin', '林舒', 1),
  ],

  chen: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        const st = s.flags.chenSu;
        const line = st === 'distance'
          ? '“她打算元旦回来。”陈野说。“我这半年学会了不吵架,也学会了不说话。”'
          : '“我这半年开始接商稿,想攒点钱。”陈野笑了一下。“人总得往前走。”';
        return pick(t, { gentle: [line, { trust: 1, close: 1 }], frank: ['“这个涨幅你负担得起吗?”他苦笑:“不好说。”', { trust: 1 }], hard: ['“管好你自己吧。”他合上画本。', { trust: -1 }] }, '陈野');
      },
    },
    {
      id: 'future', label: '问问他以后的打算',
      cond: (s) => !s.flags.c3_chen_future,
      run: (s, t) => {
        const st = s.flags.chenSu;
        return pick(t, {
          gentle: [st === 'distance'
            ? '“我想等她那边稳定了,再去深圳找她。”他说。“不是跟着,是一起。”'
            : '“我以前总想着别人的看法。”他说。“现在想想,自己的日子自己过。”', { trust: 1, close: 1, flags: { c3_chen_future: true }, v: { care: 1 } }],
          frank: ['“你不怕别人说你?”他看着你。“怕。但我更怕五十岁回头发现,什么都没做。”', { trust: 1, flags: { c3_chen_future: true }, v: { honesty: 1 } }],
        }, '陈野');
      },
    },
    signTopic('chen', '陈野', 1),
  ],

  su: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“秋天了。”苏然抱着一束干花。“陈野说你把这里照顾得很好。”', { trust: 1, close: 1 }],
        frank: ['“你们现在怎么样?”“在学着把话说完。”她笑了。“比以前慢,但真。”', { trust: 1 }],
      }, '苏然'),
    },
    {
      id: 'plan', label: '问问她的打算',
      cond: (s) => !s.flags.c3_su_plan,
      run: (s, t) => pick(t, {
        gentle: ['“我打算年底正式问他:愿不愿意来深圳。这次,不再等他先开口。”', { trust: 1, close: 1, flags: { c3_su_plan: true }, v: { care: 1 } }],
        frank: ['“你会担心他不来吗?”“会。但我不会替他决定。”', { trust: 1, flags: { c3_su_plan: true }, v: { honesty: 1 } }],
      }, '苏然'),
    },
  ],

  jiang: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        const p = pr(s);
        if (s.flags.jiang_pressured) return pick(t, {
          gentle: [`${p}礼貌地笑了笑,保持着一臂的距离。“你好。”`, { trust: 1 }],
          frank: [`“夏天那件事,我想说声对不起。”你说。${p}看了你一会儿:“……谢谢你说。”`, { trust: 2, flags: { jiang_pressured: false }, v: { honesty: 1 } }],
          hard: [`${p}没有回应。`, { trust: -1 }],
        }, '江黎');
        return pick(t, {
          gentle: [`“来了?”${p}从刨花里抬起头。“新桌椅快做好了。”`, { trust: 1, close: 1 }],
          frank: [`“你怎么看这次涨租?”${p}擦了擦手:“我觉得,这栋楼不该被这样赶空。”`, { trust: 1, close: 1 }],
          hard: [`“别在这儿碍事。”你说。${p}皱了眉。`, { trust: -1 }],
        }, '江黎');
      },
    },
    {
      id: 'organize', label: '问江黎:愿不愿意一起组织大家联名',
      cond: (s) => !s.flags.c3_jiang_org,
      run: (s, t) => pick(t, {
        gentle: [`“当然。”${pr(s)}眼睛亮了。“我去找楼上楼下的人,你负责起草。”`, { trust: 1, close: 1, flags: { c3_jiang_org: true } }],
        frank: [`“我不想一个人扛。”你说。${pr(s)}点头:“那就两个人。”`, { trust: 1, close: 1, flags: { c3_jiang_org: true }, v: { honesty: 1 } }],
        hard: [`“你反正有地方住,当然无所谓。”你说。${pr(s)}沉默了。`, { trust: -2 }],
      }, '江黎'),
    },
    {
      id: 'past', label: '问问江黎当初为什么离开原来的城市',
      cond: (s) => s.rel.jiang.trust >= 3 && !has(s, 'player', 's_jiang_past'),
      run: (s, t) => pick(t, {
        gentle: [`${pr(s)}沉默了一会儿。“我前任觉得,爱我就是替我决定一切。我走的时候,已经快不知道自己喜欢什么了。”${pr(s)}笑了笑。“和你说这些,我自己也意外。”`, { trust: 1, close: 2, learn: ['s_jiang_past'], v: { care: 1 } }],
        frank: [`“你不想说也可以。”你说。${pr(s)}看着你,许久才开口:“谢谢你给我选择。”`, { trust: 1, close: 1, learn: ['s_jiang_past'], v: { honesty: 1 } }],
      }, '江黎'),
    },
    {
      id: 'moment', label: '你们在天台坐着,气氛很安静……',
      cond: (s) => s.rel.jiang.close >= 4 && s.day >= 6 && !s.flags.c3_moment,
      run: (s, t) => {
        const p = pr(s);
        const ok = s.rel.jiang.trust >= 2;
        return pick(t, {
          gentle: ok
            ? [`“我可以吻你吗?”你轻声问。${p}笑了,点头。夜风把灯串吹得轻轻摇晃。`, { trust: 1, close: 2, flags: { c3_moment: 'yes' }, v: { care: 1 } }]
            : [`“我可以吻你吗?”你问。${p}摇头:“还不行。我需要多一点时间。”你点头,没有再说。`, { trust: 1, flags: { c3_moment: 'wait' }, v: { care: 1 } }],
          frank: ok
            ? [`“我想靠近你。你愿意吗?”${p}盯着你:“你这样问,我反而放心。”`, { trust: 1, close: 2, flags: { c3_moment: 'yes' }, v: { honesty: 1 } }]
            : [`“我想靠近你。”你直说。${p}说:“谢谢你告诉我。可我还没准备好。”`, { trust: 1, flags: { c3_moment: 'wait' }, v: { honesty: 1 } }],
          hard: [`你没有问,直接凑了过去。${p}立刻向后退开:“我没说可以。”夜风一下冷了。`, { trust: -3, flags: { c3_moment: 'pushed' }, v: { selfish: 2 } }],
          avoid: [`你们就那样坐着,什么也没发生。过了很久,${p}说:“这样也挺好。”`, { close: 1, flags: { c3_moment: 'quiet' } }],
        }, '江黎');
      },
    },
    {
      id: 'future', label: '聊聊你们之后怎么办',
      cond: (s) => s.day === 7 && !s.flags.c3_jiang_state,
      run: (s, t) => {
        const r = s.rel.jiang;
        const p = pr(s);
        const hurt = s.flags.c3_moment === 'pushed' || s.flags.jiang_pressured;
        const strong = r.trust >= 3 && r.close >= 5 && !hurt;
        return pick(t, {
          gentle: strong
            ? [`“我想慢慢来,也想认真。”${p}说。“你呢?”你说了你的。两个人都没抢着往前走。`, { trust: 1, close: 1, flags: { c3_jiang_state: 'together' }, v: { care: 1 } }]
            : [`“我愿意继续了解你。”${p}说。“但我不想被推着走。”`, { flags: { c3_jiang_state: 'slow' } }],
          frank: strong
            ? [`“我想和你在一起。你不用马上回答我。”${p}笑了:“我不用想太久。”`, { trust: 1, close: 1, flags: { c3_jiang_state: 'together' }, v: { honesty: 1 } }]
            : hurt
              ? [`“我们先做朋友吧。”${p}说。“不是不喜欢你,是我需要先觉得安全。”`, { flags: { c3_jiang_state: 'slow' } }]
              : [`“我还在想。”${p}说。“谢谢你不催我。”`, { flags: { c3_jiang_state: 'slow' } }],
          hard: [`“你现在就给我个答案。”你说。${p}沉默了一会儿,摇头:“我想,我们不该继续了。”`, { trust: -2, flags: { c3_jiang_state: 'apart' }, v: { selfish: 1 } }],
        }, '江黎');
      },
    },
    signTopic('jiang', '江黎', 1),
  ],

  ma: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“前辈!”小马拎着一袋橘子。“我妈寄来的,给你们分一点。”', { trust: 1, close: 1 }],
        frank: ['“你最近怎么样?”“好多了。”他说。“我开始上夜校了。”', { trust: 1 }],
      }, '小马'),
    },
  ],
};

/* ---------------- 物件 ---------------- */
const OBJECTS = [
  bed,
  {
    id: 'notice', loc: 'hall', x: 200, y: 250,
    label: () => '查看公告栏',
    act: (s) => ({ title: '公告栏', text: NOTICE, fx: { flags: { c3_notice: true }, time: 5 } }),
  },
  {
    id: 'phone', loc: 'home', x: 150, y: 150,
    label: () => '接听来电',
    avail: (s) => s.day >= 2 && !s.flags.c3_agent_done,
    act: (s) => ({ open: 'agent' }),
  },
  {
    id: 'laptop', loc: 'home', x: 190, y: 80,
    label: (s) => (s.flags.c3_draft ? '电脑(联名信已起草)' : '电脑(起草联名信)'),
    act: (s) => {
      if (s.flags.c3_draft) return { title: '电脑', text: '联名信已经写好,你已签名。周五晚上由周姨递交。' };
      return {
        title: '联名信',
        text: '你写下诉求:涨幅不超过 15%,租约至少一年,公开改造计划。写完,你在第一行签下了自己的名字。',
        fx: { flags: { c3_draft: true, c3_sign_you: true }, time: 60, energy: -20, log: '你起草了住户联名信。', v: { care: 1 } },
      };
    },
  },
  {
    id: 'meeting', loc: 'hall', x: 476, y: 270,
    label: () => '参加住户会议',
    avail: (s) => s.day === 3 && s.minute >= 19 * 60 && s.minute < 20.5 * 60 && !s.flags.c3_meeting,
    act: () => ({ open: 'meeting' }),
  },
  stove,
  sill,
];

/* ---------------- 事件 ---------------- */
function deliver(s, G) {
  const list = ['you', 'lin', 'chen', 'jiang'].filter((id) => s.flags['c3_sign_' + id]);
  s.flags.c3_sigs = list;
  G.addLog(s, `联名信递交,共 ${list.length} 人签名。`);
  G.toast(s, `周姨把联名信送去了。共 ${list.length} 人签名。`);
}

function resolve(s, G) {
  const f = s.flags;
  f.c3_resultSeen = true;
  const n = tenants(s).length + 1;
  const list = sigs(s);
  const ok = f.c3_draft && list.length >= n - 1;
  let msg;
  if (f.c3_informant) {
    f.c3_result = 'informant';
    s.money += 800;
    for (const id of ['lin', 'jiang', 'chen']) if (roster(s).includes(id)) s.rel[id].trust = clamp(s.rel[id].trust - 2, -3, 6);
    f.informant_exposed = true;
    msg = '房东按名单逐户谈判:你的租金锁定了一年,其他人涨幅四成。楼里传开了名单是谁给的。';
  } else if (ok) {
    f.c3_result = 'win';
    s.money -= 900;
    msg = '房东让步:涨幅降到 15%,租期保证一年。联名信成了。';
  } else {
    f.c3_result = 'lose';
    s.money -= 2400;
    msg = '房东回复:涨幅维持 40%,不接受联名。很多人开始找新房子。';
  }
  G.addLog(s, msg);
  G.toast(s, msg);
}

function linDecide(s, G) {
  const f = s.flags;
  if (f.lin_unemployed && !f.c3_lent_lin && !f.c3_lin_referred) {
    f.c3_lin_leaving = true;
    G.toast(s, '林舒家门口堆着纸箱。她决定搬回母亲所在的城市。');
    G.addLog(s, '林舒准备搬走了。');
  }
}

const EVENTS = [
  { id: 'cue_notice', day: 1, at: 9 * 60, cue: true, text: '走廊里围了几个人,公告栏上贴了一张新的通知。' },
  { id: 'cue_meeting', day: 3, at: 19 * 60, cue: true, text: '走廊里聚了不少人。住户会议开始了。' },
  { id: 'deliver', day: 5, at: 18 * 60, run: deliver },
  { id: 'result', day: 6, at: 8 * 60, run: resolve },
  { id: 'lin_decide', day: 6, at: 12 * 60, run: linDecide },
];

function open(s, kind, G) {
  if (kind === 'agent') {
    const f = s.flags;
    const choices = [
      { id: 'accept', label: '接受交易:提供住户名单,换取一年租金锁定', desc: '你会拿到优惠,但名单会被用来逐个施压。' },
      { id: 'decline', label: '拒绝', desc: '你不会在这件事里扮演任何角色。' },
    ];
    if (!has(s, 'player', 's_zhou_sale')) choices.unshift({ id: 'more', label: '先问清楚:这次涨租的真正原因', desc: '你不会承诺任何事。' });
    G.openChoice(s, {
      tag: 'agent', title: '来电',
      text: '“您好,我是房东的代理人钱经理。我们注意到您是这栋楼里比较稳定的住户。”对方的语气像是在发出邀请。“有个方案想跟您私下谈谈。”',
      choices,
    });
  } else if (kind === 'meeting') {
    G.openChoice(s, {
      tag: 'meeting', title: '住户会议',
      text: '走廊里站着十来人。周姨读完公告,大家七嘴八舌。有人说“搬就搬”,有人说“得抱团”,也有人只是低头看手机。所有人都看向了你。',
      choices: [
        { id: 'lead', label: '站出来,提议起草联名信', desc: '你会成为牵头人,要花时间,但更多人会信任你。' },
        { id: 'support', label: '表示支持,但不牵头', desc: '' },
        { id: 'silent', label: '保持沉默,看大家怎么谈', desc: '' },
        { id: 'divide', label: '私下建议大家各自找房东谈条件', desc: '对你个人更有利,但联名会变得困难。' },
      ],
    });
  }
}

function handleModal(s, tag, id, G) {
  const f = s.flags;
  if (tag === 'agent') {
    if (id === 'more') {
      G.applyFx(s, null, { learn: ['s_zhou_sale'], time: 10 });
      G.showInfo(s, '来电', '代理人迟疑片刻,压低声音:“……其实是房东打算把整栋楼卖给开发商。涨租只是让住户尽早搬走。您别外传。”');
      f.c3_agent_more = true;
      return;
    }
    f.c3_agent_done = true;
    if (id === 'accept') {
      f.c3_informant = true;
      s.values.loyalty -= 3;
      s.values.selfish += 2;
      G.addLog(s, '你接受了代理人的条件,答应提供住户名单。');
      G.showInfo(s, '来电', '“很好。名单我们周五前收到就行。”电话挂断,你的手心出了汗。');
    } else {
      s.values.loyalty += 1;
      s.values.honesty += 1;
      G.addLog(s, '你拒绝了代理人的方案。');
      G.showInfo(s, '来电', '“我知道了。”代理人的语气冷了下来。“您可以再想想。”你挂断了电话。');
    }
    return;
  }
  if (tag === 'meeting') {
    f.c3_meeting = true;
    f.c3_stance = id;
    if (id === 'lead') {
      s.values.care += 1;
      s.values.fairness += 1;
      for (const w of ['jiang', 'zhou']) s.rel[w].trust = clamp(s.rel[w].trust + 1, -3, 6);
      G.applyFx(s, null, { energy: -10 });
      G.addLog(s, '你在住户会议上站出来牵头。');
    } else if (id === 'support') {
      G.addLog(s, '你在住户会议上表示支持联名,没有牵头。');
    } else if (id === 'silent') {
      s.values.selfish += 1;
      G.addLog(s, '你在住户会议上保持沉默。');
    } else {
      s.values.selfish += 2;
      s.values.loyalty -= 1;
      for (const w of ['lin', 'jiang', 'zhou']) if (roster(s).includes(w)) s.rel[w].trust = clamp(s.rel[w].trust - 1, -3, 6);
      G.addLog(s, '你在会议后私下建议大家各自找房东谈。');
    }
    G.advanceMinutes(s, 30);
    G.showInfo(s, '住户会议', { lead: '“好,那就我来。”人群里有人轻轻松了口气。', support: '“我支持。”有人点头,但没有人站出来。', silent: '会议开了很久,没有形成什么决议。', divide: '有人若有所思,有人冷冷地看着你。' }[id]);
  }
}

/* ---------------- 章节总结 ---------------- */
function summary(s) {
  const f = s.flags;
  const sec = [];
  const res = f.c3_result || 'lose';
  let t;
  if (res === 'win') t = f.c3_stance === 'lead' ? '你牵头写下的联名信起了作用,涨幅从四成降到了一成五。你知道这不是你一个人的功劳,但这件事里有你。' : '联名信成了,涨幅降到一成五。你没有站在最前面,却站在了名字里。';
  else if (res === 'informant') t = '你拿到了一年的租金锁定,也拿到了楼里人的目光。名单是你给的,这件事很快就传开了。';
  else t = '联名没能成功,涨幅维持四成。有人开始找新房子,有人只是叹气。';
  if (f.c3_agent_more) t += ' 你从代理人那里知道了:房东打算卖楼。';
  sec.push({ title: '房租', text: t });

  let l;
  if (f.c3_lin_leaving) l = '林舒搬走了。她没来得及和你说多少话,只在门口说:“谢谢你来送我。”';
  else if (f.c3_lent_lin) l = '林舒的母亲转到了更好的病房。她把一个信封塞进你的门缝:“我会还的。”';
  else if (f.c3_lin_referred) l = '林舒拿到了面试。她练习自我介绍时,隔着墙都能听见。';
  else if (f.lin_found) l = '林舒还在这栋楼里,但没和你说过话。';
  else l = '林舒还在这栋楼里,和你保持着客气的距离。';
  sec.push({ title: '林舒', text: l });

  let c;
  if (s.flags.chenSu === 'together') c = '陈野和苏然已经搬去了深圳。他寄来一张画:这栋楼的窗口,只是最上面多了一扇窗。';
  else if (s.flags.chenSu === 'distance') c = '陈野在接商稿,苏然每个周末赶回来。他们学着在视频里说完整的话。';
  else c = '陈野一个人守着画桌,偶尔在厨房煮两人份的饭。他说,他在学着不把空位当成缺口。';
  sec.push({ title: '陈野与苏然', text: c });

  const state = f.c3_jiang_state;
  const p = pr(s);
  let j;
  if (f.c3_moment === 'pushed') j = `你没有等${p}回答。${p}拉开了距离,说话很客气,也很远。`;
  else if (state === 'together') j = `你和江黎决定认真地在一起。${p}说:“我们不赶,但也不躲。”`;
  else if (state === 'apart') j = `江黎退出了这段关系。${p}说:“我需要一个不会逼我的人。”你没有再追。`;
  else if (f.c3_moment === 'yes') j = `你们在天台上亲吻过,${p}笑着说:“我们慢慢来。”`;
  else j = '你和江黎之间还在一个暧昧又安静的阶段。谁都没有往前走,也没有往后退。';
  sec.push({ title: '江黎', text: j });

  const z = f.zhou_admitted ? '周姨承认自己早就知道要卖楼。她说:“我怕你们走得太早,我就剩一栋空楼了。”' : has(s, 'player', 's_zhou_sale') ? '你知道周姨隐瞒了卖楼的事,但你们都没有把它说开。' : '周姨还是照常扫地、送瓜子、问你吃了没。你不知道她知道多少。';
  sec.push({ title: '周姨', text: z });
  return sec;
}

function tasks(s) {
  const f = s.flags;
  const need = tenants(s).length + 1;
  const got = ['you', 'lin', 'chen', 'jiang'].filter((id) => f['c3_sign_' + id]).length;
  return [
    { text: '看走廊里的公告栏', done: !!f.c3_notice },
    { text: '在电脑上起草联名信', done: !!f.c3_draft },
    { text: `请邻居签名(${got}/${need})`, done: got >= need, hint: '起草后,和邻居交谈就能请他们签名。信任太低的人不会签。' },
    { text: '周三 19:00 参加走廊里的住户会议', done: !!f.c3_meeting },
    { text: '周五 18:00 周姨递交联名信', done: !!f.c3_sigs },
    { text: '周日 18:30 后上床,结束这一章', done: false },
  ];
}

export default {
  id: 3,
  tasks,
  season: '秋',
  title: '第三章 · 秋 · 加租之周',
  roster,
  schedule,
  topics: TOPICS,
  objects: OBJECTS,
  events: EVENTS,
  open,
  handleModal,
  summary,
  intro: (s) => `秋天,梧桐叶把窗台落满。公告栏上贴出了一张通知:房东变更,租金十二月起涨四成。\n\n你的钱包里还剩 ${s.money} 元。邻居们要不要联起手来,还是各找各的路,全看这个星期。\n\n周五晚上由周姨递交联名信。`,
  goal: (s) => (s.day <= 5 ? `目标:联合邻居(已起草:${s.flags.c3_draft ? '是' : '否'})。周五 18:00 联名信递交。` : s.day === 6 ? '结果已公布。' : '周末的最后一天。'),
};
