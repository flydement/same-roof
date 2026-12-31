// 第四章 · 冬 · 年夜饭
import { NPC_INFO, pick, has, clamp, pr } from '../shared.js';
import { bed, stove, sill, baseSchedule } from './common.js';

/* ---------------- 名单与日程 ---------------- */
const ALL = ['lin', 'chen', 'su', 'zhou', 'jiang', 'ma'];
const roster = () => ALL;

/** 这一章仍住在楼里的人。 */
function residents(s) {
  const r = ['zhou', 'jiang'];
  if (!s.flags.c3_lin_leaving) r.push('lin');
  if (s.flags.chenSu !== 'together') r.push('chen');
  return r;
}

const accept = {
  lin: (s) => s.rel.lin.trust >= 1 && !(s.flags.lin_found && !s.flags.lin_apologized),
  chen: (s) => s.rel.chen.trust >= 2,
  ma: (s) => s.rel.ma.trust >= 1,
  jiang: (s) => s.rel.jiang.close >= 2 && s.flags.c3_jiang_state !== 'apart',
  zhou: () => true,
};

const invited = (s, id) => !!s.flags['c4_invite_' + id];
export function attendees(s) {
  const out = ['zhou'];
  for (const id of ['lin', 'chen', 'su', 'ma', 'jiang']) if (invited(s, id)) out.push(id);
  return out;
}

function schedule(id, s) {
  const h = s.minute / 60;
  const between = (a, b) => h >= a && h < b;
  const d = s.day;
  if (d === 6 && between(18.5, 22.5) && attendees(s).includes(id)) return 'kitchen';
  if (id === 'ma' && !s.flags.ma_unemployed && d <= 5) return baseSchedule(id, s);
  if (!residents(s).includes(id)) {
    // 非住户:周日白天顺路来一趟(若邀请过)
    if (d === 7 && between(10, 13) && invited(s, id)) return 'hall';
    return 'out';
  }
  if (id === 'lin' && d === 7 && between(10, 12)) return 'hall';
  if (id === 'jiang' && d === 7 && between(6, 9)) return 'stair';
  return baseSchedule(id, s);
}

/* ---------------- 话题 ---------------- */
function inviteTopic(npc, name) {
  return {
    id: 'invite', label: `邀请${name}周六来吃年夜饭`,
    cond: (s) => !invited(s, npc) && !s.flags['c4_declined_' + npc] && s.day <= 6,
    run: (s, t) => {
      if (accept[npc](s)) {
        const fx = { trust: 1, close: 1, flags: { ['c4_invite_' + npc]: true }, v: { care: 1 } };
        if (npc === 'chen' && accept.chen(s)) fx.flags.c4_invite_su = s.flags.chenSu !== 'apart';
        return pick(t, {
          gentle: [`${name}笑了:“好,我来。我带点东西。”`, fx],
          frank: [`“我想你来。”你说。${name}看了你一会儿:“好。”`, { ...fx, v: { honesty: 1 } }],
          hard: [`“你来不来?”你说得像命令。${name}还是点头了,但眼神有些远。`, { ...fx, trust: 0 }],
        }, name);
      }
      return [`${name}摇头:“谢谢,但我想我今年……不去了。”你没有再劝。`, { flags: { ['c4_declined_' + npc]: true } }];
    },
  };
}

function reflectTopic(npc, name, lines) {
  return {
    id: 'reflect', label: '聊聊这一年',
    cond: (s) => !s.flags['c4_reflect_' + npc],
    run: (s, t) => pick(t, {
      gentle: [lines(s, 'gentle'), { trust: 1, close: 1, flags: { ['c4_reflect_' + npc]: true } }],
      frank: [lines(s, 'frank'), { trust: 1, flags: { ['c4_reflect_' + npc]: true }, v: { honesty: 1 } }],
    }, name),
  };
}

const TOPICS = {
  zhou: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“冷了,穿厚点。”周姨往你手里塞了一个暖手宝。', { trust: 1, close: 1 }],
        frank: ['“周姨,今年你累吗?”“累。”她直说。“但值。”', { trust: 1 }],
        hard: ['“忙你的吧。”周姨摆摆手。', { trust: -1 }],
      }, '周姨'),
    },
    {
      id: 'gossip', label: '打听楼里的事',
      run: (s, t) => {
        if (t === 'hard' || t === 'avoid') return ['周姨摆摆手:“年轻人,别什么都问。”', { time: 5 }];
        const hints = [
          '',
          '“年关了,楼里的人都在想要不要回家。”',
          '“你电话响了没?家里人总是年底才想起催。”',
          '“小黎准备了一箱木头玩具,说要送给孩子们。”',
          '“后天是年夜饭。你要请哪些人,要想好。”',
          '“明天备菜,别拖。没有人喜欢吃外卖的年夜饭。”',
          '“晚上热闹了,别喝多。”',
          '“今年过完,这栋楼会是什么样,我心里也没底。”',
        ];
        return [hints[s.day] || '“今天没什么新鲜事。”', { trust: t === 'gentle' ? 1 : 0, time: 15 }];
      },
    },
    reflectTopic('zhou', '周姨', (s) => (s.flags.informant_exposed ? '“你出卖过邻居,我知道。”她叹了口气。“但你来看我,我也知道。人不是只有一面。”' : s.flags.zhou_admitted ? '“我瞒了你们那么久。”她说。“你还愿意坐在我这儿,我这辈子也算值了。”' : '“这一年楼里发生的事,够我讲十年。”她笑了。“你是个有数的孩子。”')),
    {
      id: 'key', label: '借备用钥匙',
      cond: (s) => s.flags.key_day !== s.day,
      run: (s, t) => {
        const give = ['“就一天啊。”她把钥匙塞给你。', { debt: 1, flags: { key_day: s.day } }];
        return pick(t, { gentle: s.rel.zhou.trust >= 2 ? give : ['“钥匙可不是谁都能借的。”', {}], frank: s.rel.zhou.trust >= 3 ? give : ['“你想进谁家?”', { trust: -1 }], hard: ['“不行。”', { trust: -1 }] }, '周姨');
      },
    },
  ],

  lin: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        if (s.flags.lin_found && !s.flags.lin_apologized) return ['林舒看了你一眼,没有说话。', {}];
        return pick(t, {
          gentle: ['“冷吧?”林舒把一杯姜茶放到你手里。', { trust: 1, close: 1 }],
          frank: ['“今年,我们都变了一点。”她说。“你也是。”', { trust: 1 }],
          hard: ['“有事吗?”林舒的语气很淡。', { trust: -1 }],
        }, '林舒');
      },
    },
    inviteTopic('lin', '林舒'),
    reflectTopic('lin', '林舒', (s) => {
      if (s.flags.broke_promise) return '“你说过会替我说话。”她平静地说。“我今年学到的是:别指望别人替我说话。”';
      if (s.flags.sabotaged) return '“春天那封附言,我留着。”她说。“不是为了恨你,是为了记得。”';
      if (s.flags.c3_lent_lin) return '“这一年你借过我钱,听过我哭。”她说。“我一定会还的,而且会记得。”';
      return '“这一年我很累。”她说。“但有几个瞬间,我觉得自己没那么孤单。”';
    }),
  ],

  chen: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“冷了。”陈野递来一张新画的贺卡。“送你,画的是我们这一层。”', { trust: 1, close: 1 }],
        frank: ['“你今年有什么想说的?”“我学会了说‘我害怕’。”他笑。', { trust: 1 }],
        hard: ['“忙。”陈野低下头。', { trust: -1 }],
      }, '陈野'),
    },
    inviteTopic('chen', '陈野'),
    reflectTopic('chen', '陈野', (s) => (s.flags.pushed_su_stay ? '“你说过‘她该让一让’。”他挠挠头。“我当时觉得你站在我这边,现在才明白,那是在帮我躲。”' : s.flags.relay_told ? '“你替我说出了我没说出口的话。”他说。“我生气过,也感谢过。”' : '“这一年我学会了把话说完。”他说。“慢,但真。”')),
  ],

  su: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“新年快乐。”苏然拎着一个小纸盒。“深圳的特产,不值钱。”', { trust: 1, close: 1 }],
        frank: ['“你们现在?”“在一起。”她说得很平静。', { trust: 1 }],
      }, '苏然'),
    },
  ],

  ma: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        if (s.flags.ma_unemployed && s.flags.c2_cut === 'ma') return pick(t, {
          gentle: ['“前辈。”小马局促地笑了笑。“我现在在另一家公司,算是……站稳了。”', { trust: 1 }],
          frank: ['“你还记得夏天那件事吗?”你问。他沉默了一下:“记得。我不怪你,但我也没法假装没事。”', { trust: 1, v: { honesty: 1 } }],
        }, '小马');
        return pick(t, { gentle: ['“前辈!新年好!”小马举着一袋糖。', { trust: 1, close: 1 }], frank: ['“你今年长大了。”“都是被逼的。”他笑。', { trust: 1 }] }, '小马');
      },
    },
    inviteTopic('ma', '小马'),
    reflectTopic('ma', '小马', (s) => (s.flags.c2_party_choice === 'callout' ? '“聚会上你当场说我那句话不对。”他说。“我生了好几天气,后来想明白了。”' : s.flags.ma_landed ? '“那次你提醒我,让我多了三个月准备。”他说。“我记着。”' : '“这一年我学到了不少。”他说。“有的课程,不是我想上的。”')),
  ],

  jiang: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        const p = pr(s);
        return pick(t, {
          gentle: [`“冷了,别站风口。”${p}把一块旧毛毯披到你肩上。`, { trust: 1, close: 1 }],
          frank: [`“这一年,你过得好吗?”${p}想了一会儿:“有你在,不算坏。”`, { trust: 1, close: 1 }],
          hard: [`${p}看了你一眼,没有说话。`, { trust: -1 }],
        }, '江黎');
      },
    },
    inviteTopic('jiang', '江黎'),
    reflectTopic('jiang', '江黎', (s) => {
      const st = s.flags.c3_jiang_state;
      const p = pr(s);
      if (st === 'together') return `“你让我知道,被爱不一定意味着被控制。”${p}说。`;
      if (st === 'apart') return `“我们不适合。”${p}说。“但我谢谢你让我知道自己要的是什么。”`;
      if (s.flags.c3_moment === 'pushed') return `“有一件事我一直没说。”${p}看着你。“那天你没问我。我花了很久才不怕。”`;
      return `“我们慢慢来,对吧?”${p}笑。“这样很好。”`;
    }),
    {
      id: 'gift', label: '收下江黎做的小木件',
      cond: (s) => s.day >= 6 && !s.flags.c4_gift && s.rel.jiang.close >= 3,
      run: (s) => [`${pr(s)}递来一个手掌大的木制小屋,窗口是镂空的,背面刻着这栋楼的名字。“放在窗台上,灯一亮,就像有人在家。”`, { trust: 1, close: 1, flags: { c4_gift: true } }],
    },
  ],
};

/* ---------------- 物件 ---------------- */
const nonResidentsToInvite = (s) => {
  const list = [];
  if (!residents(s).includes('lin') && !invited(s, 'lin') && !s.flags.c4_declined_lin) list.push('lin');
  if (!residents(s).includes('chen') && !invited(s, 'chen') && !s.flags.c4_declined_chen) list.push('chen');
  if (!invited(s, 'ma') && s.flags.ma_unemployed && !s.flags.c4_declined_ma) list.push('ma');
  return list;
};

const RINGS = { 2: 'call1', 4: 'call2', 7: 'call3' };

const OBJECTS = [
  bed,
  {
    id: 'phone', loc: 'home', x: 150, y: 150,
    label: (s) => (s.flags.c4_ring === s.day && !s.flags['c4_call_' + s.day] ? '接听来电(响着)' : '电话'),
    act: (s) => {
      if (s.flags.c4_ring === s.day && !s.flags['c4_call_' + s.day]) return { open: RINGS[s.day] };
      if (nonResidentsToInvite(s).length && s.day <= 6) return { open: 'invite_menu' };
      return { title: '电话', text: '没有来电。你翻了翻通讯录,没有人是必须此刻打给的。' };
    },
  },
  {
    id: 'market', loc: 'kitchen', x: 440, y: 360,
    label: () => '采购年夜饭食材(90 分钟)',
    avail: (s) => s.day >= 4 && s.day <= 6 && !s.flags.c4_shop,
    act: (s) => ({
      title: '采购', text: '你拎着满满的袋子回来,手指冻得通红。',
      fx: { flags: { c4_shop: true }, time: 90, energy: -15, money: -300, log: '你采购了年夜饭的食材。' },
    }),
  },
  {
    id: 'feast', loc: 'kitchen', x: 110, y: 455,
    label: () => '准备年夜饭(2 小时)',
    avail: (s) => s.day === 6 && s.flags.c4_shop && !s.flags.c4_cook && s.minute < 18.5 * 60,
    act: (s) => ({
      title: '厨房', text: '你把鱼、肉、青菜一道一道备好。灶火映着窗玻璃,屋里全是热气。',
      fx: { flags: { c4_cook: true }, time: 120, energy: -25, log: '你备好了年夜饭。', v: { care: 1 } },
    }),
  },
  {
    id: 'table', loc: 'kitchen', x: 400, y: 450,
    label: () => '开席',
    avail: (s) => s.day === 6 && s.minute >= 19 * 60 && s.minute < 22.5 * 60 && !s.flags.c4_dinner,
    act: () => ({ open: 'dinner' }),
  },
  stove,
  { ...sill, label: () => '在窗边站一会儿' },
];

/* ---------------- 事件 ---------------- */
function ring(s, G) {
  s.flags.c4_ring = s.day;
  G.toast(s, '你的手机在屋里响了。');
}

const EVENTS = [
  { id: 'ring1', day: 2, at: 20 * 60, run: ring },
  { id: 'ring2', day: 4, at: 20 * 60, run: ring },
  { id: 'ring3', day: 7, at: 12 * 60, run: ring },
  { id: 'no_dinner', day: 6, at: 22.5 * 60, run: (s, G) => { if (!s.flags.c4_dinner) { s.flags.c4_dinner = 'skipped'; G.addLog(s, '年夜饭没有办成。'); } } },
];

/* ---------------- 选择与年夜饭 ---------------- */
const mood = (s, n) => { s.flags.parent_mood = (s.flags.parent_mood || 0) + n; };

function open(s, kind, G) {
  const f = s.flags;
  if (kind === 'call1') {
    G.openChoice(s, {
      tag: 'call1', title: '妈妈的电话',
      text: '“你王阿姨家孩子都抱上二胎了,你呢?有没有对象?你爸说了,今年过年必须带人回来。”电话那头的声音又急又亲。',
      choices: [
        { id: 'truth', label: '“有个人在接触,但不急,也不想被推着走。”', desc: '说实话。' },
        { id: 'lie', label: '“有的,下次带回来看看。”', desc: '先让她安心。' },
        { id: 'wave', label: '“再说吧,我还忙。”', desc: '' },
        { id: 'assert', label: '“这是我自己的事,请不要再催。”', desc: '' },
      ],
    });
  } else if (kind === 'call2') {
    const ctx = f.c2_cut === 'lin' || f.c2_cut === 'ma' ? '你在这家公司的选择,他们也许并不知情。' : '';
    G.openChoice(s, {
      tag: 'call2', title: '爸爸的电话',
      text: `“听说你们公司裁员了?你没事吧?要不回老家考个编制,稳定。”${ctx}`,
      choices: [
        { id: 'honest', label: '如实说:“我没事,但有同事被裁了。”', desc: '' },
        { id: 'rosy', label: '“都好,不用担心。”', desc: '' },
        { id: 'stand', label: '“我想再留一年,把这里的事做完。”', desc: '' },
      ],
    });
  } else if (kind === 'call3') {
    const lie = f.c4_lie_parent ? '“对了,你说要带的人呢?”' : '';
    G.openChoice(s, {
      tag: 'call3', title: '妈妈的电话',
      text: `“过年你回不回来?你爸把房间都收拾好了。”${lie}`,
      choices: [
        { id: 'home', label: '“回,我买票。”', desc: '' },
        { id: 'both', label: '“先回去几天,再回来。”', desc: '' },
        { id: 'stay', label: '“今年想留在这里,和朋友们一起过。”', desc: '' },
      ],
    });
  } else if (kind === 'invite_menu') {
    const choices = nonResidentsToInvite(s).map((id) => ({ id, label: `打电话邀请${NPC_INFO[id].name}`, desc: '' }));
    choices.push({ id: 'cancel', label: '不打了', desc: '' });
    G.openChoice(s, { tag: 'invite', title: '通讯录', text: '这些人已经不住在这栋楼里了。', choices });
  } else if (kind === 'dinner') {
    const att = attendees(s);
    const feast = f.c4_shop && f.c4_cook;
    f.c4_quality = feast ? 2 : f.c4_shop ? 1 : 0;
    const names = att.filter((id) => id !== 'su').map((id) => NPC_INFO[id].name).join('、') + (att.includes('su') ? '、苏然' : '');
    G.openChoice(s, {
      tag: 'dinner_a', title: '年夜饭',
      text: `${feast ? '满满一桌菜,热气腾腾。' : f.c4_shop ? '你只做了一半,剩下的是楼下买来的。' : '外卖盒摆了一桌,大家客气地不提这件事。'}到场的人:${names}。\n\n所有人看向你:“来,说两句。”`,
      choices: [
        { id: 'warm', label: '真诚地谢谢大家这一年', desc: '' },
        { id: 'joke', label: '开个玩笑,把气氛带起来', desc: '' },
        { id: 'skip', label: '“吃吧吃吧,菜要凉了”', desc: '' },
      ],
    });
  }
}

function beatB(s, G) {
  const f = s.flags;
  const att = attendees(s);
  if (att.includes('lin') && (f.broke_promise || f.sabotaged || f.c2_cut === 'lin' || f.lin_found)) {
    return G.openChoice(s, {
      tag: 'dinner_b', title: '年夜饭',
      text: '林舒放下筷子。“今天我来,是想听你说一句话。”她没说是哪一句,但所有人都知道她在说什么。',
      choices: [
        { id: 'lin_apologize', label: '诚恳地道歉,不找借口', desc: '' },
        { id: 'lin_justify', label: '解释当时的处境:“公事就是公事”', desc: '' },
        { id: 'lin_silent', label: '沉默', desc: '' },
      ],
    });
  }
  if (att.includes('ma') && f.ma_unemployed) {
    return G.openChoice(s, {
      tag: 'dinner_b', title: '年夜饭',
      text: '小马举起杯子,手有些抖。“我想谢谢大家。也想……问问前辈一件事。当时那份名单,你是怎么想的?”',
      choices: [
        { id: 'ma_truth', label: '告诉他当时的真实想法和顾虑', desc: '' },
        { id: 'ma_deflect', label: '“都过去了,喝酒”', desc: '' },
      ],
    });
  }
  if (att.includes('chen') && att.includes('su')) {
    return G.openChoice(s, {
      tag: 'dinner_b', title: '年夜饭',
      text: '苏然和陈野对视了一眼。苏然说:“我们想正式告诉大家,明年春天,我们要办一个简单的婚礼。”桌上安静了一瞬。',
      choices: [
        { id: 'cs_toast', label: '带头举杯祝福', desc: '' },
        { id: 'cs_ask', label: '问他们:这是你们都想要的吗', desc: '你问得很认真,大家都听见了。' },
        { id: 'cs_silent', label: '笑着点头,没多说', desc: '' },
      ],
    });
  }
  return G.openChoice(s, {
    tag: 'dinner_b', title: '年夜饭',
    text: '桌上的话题漫开了:谁今年最难,谁今年最值得。有人提议每人说一个新年愿望。',
    choices: [
      { id: 'wish_real', label: '说一个真正的愿望', desc: '' },
      { id: 'wish_light', label: '说个轻松的,逗大家笑', desc: '' },
    ],
  });
}

function beatC(s, G) {
  const f = s.flags;
  const att = attendees(s);
  if (att.includes('jiang')) {
    const p = pr(s);
    return G.openChoice(s, {
      tag: 'dinner_c', title: '年夜饭',
      text: `你的手机又响了。是妈妈:“你那边怎么这么热闹?身边有谁?”江黎就坐在你旁边,正在剥一只橘子。`,
      choices: [
        { id: 'intro_friend', label: `“一个很重要的朋友。”(符合你们现在的步调)`, desc: '' },
        { id: 'intro_ask', label: `先低声问江黎:“我可以怎么介绍你?”`, desc: '会让电话那头等一下。' },
        { id: 'intro_partner', label: '“是我对象。”(没有问过江黎)', desc: '' },
        { id: 'intro_skip', label: '挂掉电话,回头再说', desc: '' },
      ],
    });
  }
  return G.openChoice(s, {
    tag: 'dinner_c', title: '年夜饭',
    text: '你的手机响了。是妈妈:“你那边怎么这么热闹?身边都是谁?”桌边的人都在假装没听见。',
    choices: [
      { id: 'fam_proud', label: '“都是这一年我最重要的人。”', desc: '' },
      { id: 'fam_small', label: '“就是几个邻居。”', desc: '' },
    ],
  });
}

function fin(s, G) {
  const f = s.flags;
  f.c4_dinner = true;
  G.advanceMinutes(s, 40);
  G.addLog(s, '年夜饭结束了。');
  G.showInfo(s, '年夜饭结束', '碗筷收完时已经快十点。有人在窗边抽烟,有人在厨房洗碗,有人坐着没走。你站在门边,把灯关了一半。');
}

function handleModal(s, tag, id, G) {
  const f = s.flags;
  const rel = (who, key, n) => { s.rel[who][key] = clamp(s.rel[who][key] + n, key === 'close' ? 0 : -3, 6); };
  if (tag === 'call1') {
    f['c4_call_' + s.day] = true;
    if (id === 'truth') { s.values.honesty += 2; mood(s, -1); G.addLog(s, '你对妈妈说了实话。'); }
    else if (id === 'lie') { s.values.honesty -= 2; mood(s, 1); f.c4_lie_parent = true; G.addLog(s, '你对妈妈说“下次带回来看看”。'); }
    else if (id === 'assert') { s.values.honesty += 1; s.values.selfish += 1; mood(s, -2); G.addLog(s, '你让妈妈别再催。'); }
    else G.addLog(s, '你敷衍了妈妈。');
    return G.showInfo(s, '妈妈的电话', { truth: '电话那头沉默了好一会儿。“……你自己心里有数就行。”', lie: '“那就好,那就好!”妈妈的声音一下亮了,你心里却沉了一下。', wave: '“你总是这样。”妈妈叹了口气。', assert: '“……你翅膀硬了。”妈妈挂了电话。' }[id]);
  }
  if (tag === 'call2') {
    f['c4_call_' + s.day] = true;
    if (id === 'honest') { s.values.honesty += 1; mood(s, 1); }
    else if (id === 'rosy') { s.values.honesty -= 1; }
    else { s.values.selfish += 1; s.values.honesty += 1; mood(s, -1); }
    G.addLog(s, '你接了爸爸的电话。');
    return G.showInfo(s, '爸爸的电话', { honest: '“嗯。”爸爸说。“有同事被裁,你心里也不好受吧。”这是他很少说的话。', rosy: '“那就好。”爸爸松了口气,你却觉得喉咙发紧。', stand: '“你想清楚了就好。”爸爸停了一下。“……别太累。”' }[id]);
  }
  if (tag === 'call3') {
    f['c4_call_' + s.day] = true;
    f.c4_home = id;
    if (id === 'home') mood(s, 2);
    else if (id === 'both') mood(s, 1);
    else { mood(s, -2); s.values.selfish += 1; }
    if (f.c4_lie_parent && id !== 'stay') { mood(s, -1); G.addLog(s, '“你说要带的人呢?”你没能回答。'); }
    G.addLog(s, id === 'stay' ? '你告诉妈妈今年留在这里过年。' : '你告诉妈妈你会回家。');
    return G.showInfo(s, '妈妈的电话', { home: '“好,好。”妈妈很高兴。“我给你包饺子。”', both: '“那也行。”妈妈想了想。“多住几天。”', stay: '“……那你要照顾好自己。”妈妈的声音轻了下去。' }[id]);
  }
  if (tag === 'invite') {
    if (id === 'cancel') return;
    if (accept[id](s)) {
      f['c4_invite_' + id] = true;
      if (id === 'chen') f.c4_invite_su = f.chenSu !== 'apart';
      s.values.care += 1;
      G.addLog(s, `你邀请了${NPC_INFO[id].name}来吃年夜饭,对方答应了。`);
      return G.showInfo(s, '电话', `${NPC_INFO[id].name}沉默了几秒:“……好。我来。”`);
    }
    f['c4_declined_' + id] = true;
    return G.showInfo(s, '电话', `${NPC_INFO[id].name}说:“谢谢你想到我。但我今年不去了。”`);
  }
  if (tag === 'dinner_a') {
    f.c4_warm = f.c4_warm || 0;
    for (const w of attendees(s)) {
      if (id === 'warm' && s.rel[w]) rel(w, 'trust', 1);
    }
    if (id === 'warm') { s.values.honesty += 1; s.values.care += 1; f.c4_warm += 1; }
    else if (id === 'joke') f.c4_warm += 1;
    G.advanceMinutes(s, 20);
    return beatB(s, G);
  }
  if (tag === 'dinner_b') {
    if (id === 'lin_apologize') { rel('lin', 'trust', 3); s.values.honesty += 2; f.c4_lin_resolved = 'apology'; f.c4_warm = (f.c4_warm || 0) + 1; }
    else if (id === 'lin_justify') { rel('lin', 'trust', -1); s.values.honesty += 0; f.c4_lin_resolved = 'justify'; }
    else if (id === 'lin_silent') { rel('lin', 'trust', -2); f.c4_lin_resolved = 'silent'; }
    else if (id === 'ma_truth') { rel('ma', 'trust', 2); s.values.honesty += 2; f.c4_ma_resolved = 'truth'; f.c4_warm = (f.c4_warm || 0) + 1; }
    else if (id === 'ma_deflect') { rel('ma', 'trust', -1); f.c4_ma_resolved = 'deflect'; }
    else if (id === 'cs_toast') { rel('chen', 'trust', 1); s.values.care += 1; f.c4_cs_reaction = 'toast'; f.c4_warm = (f.c4_warm || 0) + 1; }
    else if (id === 'cs_ask') { s.values.honesty += 1; s.values.care += 1; f.c4_cs_reaction = 'ask'; rel('chen', 'close', 1); }
    else if (id === 'cs_silent') f.c4_cs_reaction = 'silent';
    else if (id === 'wish_real') { s.values.honesty += 1; s.values.care += 1; f.c4_warm = (f.c4_warm || 0) + 1; }
    else f.c4_warm = (f.c4_warm || 0) + 1;
    G.advanceMinutes(s, 30);
    return beatC(s, G);
  }
  if (tag === 'dinner_c') {
    if (id === 'intro_friend') { s.rel.jiang.trust = clamp(s.rel.jiang.trust + 1, -3, 6); s.values.honesty += 1; f.c4_intro = 'friend'; }
    else if (id === 'intro_ask') { s.rel.jiang.trust = clamp(s.rel.jiang.trust + 2, -3, 6); s.rel.jiang.close = clamp(s.rel.jiang.close + 1, 0, 6); s.values.care += 2; f.c4_intro = 'asked'; }
    else if (id === 'intro_partner') { s.rel.jiang.trust = clamp(s.rel.jiang.trust - 2, -3, 6); s.values.selfish += 1; f.c4_intro = 'assumed'; mood(s, 1); }
    else if (id === 'intro_skip') f.c4_intro = 'skip';
    else if (id === 'fam_proud') { s.values.honesty += 1; s.values.care += 1; f.c4_intro = 'proud'; mood(s, 0); }
    else f.c4_intro = 'small';
    return fin(s, G);
  }
}

/* ---------------- 章节总结(同时是全年结局的一部分) ---------------- */
function summary(s) {
  const f = s.flags;
  const sec = [];
  const q = f.c4_quality;
  let d;
  if (f.c4_dinner === 'skipped' || !f.c4_dinner) d = '年夜饭没有办成。这一年里最后的一顿团圆饭,你一个人吃的。';
  else d = `年夜饭上有 ${attendees(s).length} 个人。${q === 2 ? '每道菜都是你做的。' : q === 1 ? '你只做了一半的菜。' : '桌上摆的是外卖。'}${(f.c4_warm || 0) >= 3 ? ' 饭桌上笑声不断。' : ' 气氛有些拘谨。'}`;
  sec.push({ title: '年夜饭', text: d });
  const fm = { home: '你决定回家过年。', both: '你决定先回家几天,再回来。', stay: '你决定今年留在这里过年。' }[f.c4_home] || '你没有接到妈妈最后一个电话。';
  const pm = f.parent_mood || 0;
  sec.push({ title: '家人', text: `${fm} ${pm >= 2 ? '妈妈在电话里笑着说“路上小心”。' : pm <= -2 ? '妈妈说话时有些冷淡,你知道她在生气,也在担心。' : '妈妈的语气里有担心,也有放手。'}${f.c4_lie_parent ? ' 你说过会带人回来,这话终究要兑现或解释。' : ''}` });
  return sec;
}

function tasks(s) {
  const f = s.flags;
  const guests = attendees(s).length - 1;
  return [
    { text: `邀请客人(已答应 ${guests} 人)`, done: guests >= 1, hint: '和楼里的人交谈邀请;已经搬走的人,用家里的电话打过去。' },
    { text: '周二、周四晚上 20:00 接家里的电话', done: !!(f.c4_call_2 && f.c4_call_4) },
    { text: '周四到周六,去厨房采购食材', done: !!f.c4_shop },
    { text: '周六 18:30 前在厨房备菜', done: !!f.c4_cook },
    { text: '周六 19:00 后在厨房开席', done: !!f.c4_dinner && f.c4_dinner !== 'skipped' },
    { text: '周日中午接妈妈的电话,决定去留', done: !!f.c4_home },
  ];
}

export default {
  id: 4,
  tasks,
  season: '冬',
  title: '第四章 · 冬 · 年夜饭',
  roster,
  residents,
  schedule,
  topics: TOPICS,
  objects: OBJECTS,
  events: EVENTS,
  open,
  handleModal,
  summary,
  intro: (s) => `冬天到了。城里的人都开始往回赶,楼里却越来越空。\n\n这一周,家里会来电话,你也想在周六办一桌年夜饭,请想请的人。\n\n没有人替你决定请谁。\n\n准备:邀请客人,采购(周四起),备菜(周六 18:30 前),周六晚上开席。`,
  goal: (s) => (s.day <= 5 ? '目标:邀请客人、采购食材、周六 19:00 开席。接听父母的电话。' : s.day === 6 ? '今晚开席。' : '最后一天。'),
};
