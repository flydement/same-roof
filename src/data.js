// 内容数据:角色、日程、秘密、对话、可交互物件、结局文本。
// 本文件只读取状态并返回「文本 + 效果(fx)」,不直接修改状态。

export const NPC_INFO = {
  lin: { name: '林舒', color: '#e07a9a', idx: 0, home: 'lin', desc: '同部门同事,竞争同一个晋升名额。住隔壁。' },
  chen: { name: '陈野', color: '#6fb0e0', idx: 1, home: 'chen', desc: '自由插画师。住在另一侧邻居。' },
  su: { name: '苏然', color: '#8fd18f', idx: 2, home: 'chen', desc: '陈野的伴侣,工程师,周末常来。' },
  zhou: { name: '周姨', color: '#e0b45a', idx: 3, home: 'zhou', desc: '楼管。什么事都知道一点。' },
};
export const NPC_IDS = Object.keys(NPC_INFO);

export const VALUE_NAMES = {
  honesty: '诚实',
  loyalty: '忠诚',
  fairness: '公平',
  selfish: '自利',
  care: '关怀',
};

export const SECRETS = {
  s_lin_mother: { subject: 'lin', title: '林舒母亲住院的事' },
  s_chen_offer: { subject: 'chen', title: '苏然拿到深圳工作的事' },
  s_chen_fear: { subject: 'chen', title: '陈野不敢说出口的顾虑' },
};

export const TONES = {
  gentle: '温和',
  frank: '坦率',
  avoid: '回避',
  hard: '强硬',
};

export const DAY_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];

/* ---------------- 日程 ---------------- */
// 返回此刻 NPC 应该在的位置 id;'out' 表示不在楼里。
export function schedule(id, day, minute, flags = {}) {
  const h = minute / 60;
  const between = (a, b) => h >= a && h < b;
  switch (id) {
    case 'lin': {
      if ((day === 3 || day === 5) && between(15, 17.5)) return 'out';
      if (day === 6 && between(10, 16)) return 'out';
      if (between(8, 8.5) || between(12, 12.7) || between(19, 19.5)) return 'kitchen';
      return 'lin';
    }
    case 'chen': {
      if (day === 4 && between(14, 17)) return 'out';
      if (day === 7 && between(17.5, 18.5)) return 'stair';
      if (day === 7 && h >= 18.5 && flags.chenSu === 'together') return 'out';
      if (between(18.5, 19.5)) return 'kitchen';
      return 'chen';
    }
    case 'su': {
      if (day === 1) return between(19, 20) ? 'kitchen' : between(20, 22.5) ? 'chen' : 'out';
      if (day === 3 || day === 5) {
        if (between(18, 18.5)) return 'chen';
        if (between(18.5, 19.5)) return 'kitchen';
        return between(19.5, 23.5) ? 'chen' : 'out';
      }
      if (day === 6) return between(10, 18.5) ? 'chen' : between(18.5, 19.5) ? 'kitchen' : 'chen';
      if (day === 7) return between(7, 17.5) ? 'chen' : between(17.5, 18) ? 'stair' : 'out';
      return 'out';
    }
    case 'zhou': {
      if (between(7, 9) || between(18, 19.5)) return 'hall';
      if (between(12, 12.7)) return 'kitchen';
      return 'zhou';
    }
    default:
      return 'out';
  }
}

/* ---------------- 对话辅助 ---------------- */
const nm = (id) => NPC_INFO[id].name;
const has = (s, who, id) => s.knows[who].includes(id);

function pick(t, m, name) {
  if (m[t]) return m[t];
  if (t === 'avoid') return [`你把话题岔开了。${name}顺着聊了几句无关紧要的事。`, { time: 5 }];
  return [`${name}礼貌地应了一声,没有多说。`, {}];
}

/* ---------------- 各角色话题 ---------------- */
function resultLine(s) {
  const p = s.flags.promoted;
  if (s.flags.sabotaged) return '“附言的事,我不想再提。”';
  if (p && s.flags.helped_lin) return '“恭喜。”她笑了笑。“我最后那一小时你也帮了,所以我服气。”';
  if (p) return '“恭喜你。”她说得很平静,指节却捏得发白。';
  if (s.flags.helped_lin) return '“谢谢你那一小时。”她说。“我知道你本来可以赢的。”';
  return '“我拿到了。”她说,没有笑。“你的方案其实也很好。”';
}

const TOPICS = {
  lin: [
    {
      id: 'greet',
      label: '打个招呼',
      run: (s, t) => {
        const n = '林舒';
        if (s.flags.lin_found) return ['林舒看了你一眼,没有说话,把门关上了一半。', {}];
        if (s.flags.lin_suspects && !s.flags.lin_confronted) {
          const base = { flags: { lin_confronted: true } };
          return pick(t, {
            gentle: ['“昨天,我房间里的东西位置不对。”她盯着你。“周姨说有人来过。”你含糊了几句,她没有追问。', { ...base }],
            frank: ['你承认自己进过她的房间。她沉默了很久。“……我宁愿你一开始就问我。”', { ...base, trust: 1, v: { honesty: 2 } }],
            hard: ['“你想多了。”你说。她看了你很久,没有再说话。', { ...base, trust: -1, v: { honesty: -1 } }],
            avoid: ['你低头换了话题。她的目光一直没离开你。', { ...base, trust: -1 }],
          }, n);
        }
        return pick(t, {
          gentle: ['“早。”林舒点点头。她的黑眼圈很重,笑容很礼貌。', { trust: 1, close: 1 }],
          frank: ['“你桌上的灯也亮到很晚,也在赶材料?”“……你消息倒灵通。”她笑了一下,没有躲开。', { trust: 1 }],
          hard: ['“别以为你能赢。”林舒的笑意淡下去。“那就周五见。”', { trust: -1, v: { selfish: 1 } }],
        }, n);
      },
    },
    {
      id: 'promo',
      label: '聊聊晋升的事',
      cond: (s) => s.day <= 5,
      run: (s, t) => {
        const tr = s.rel.lin.trust;
        return pick(t, {
          gentle: tr >= 2
            ? ['“说实话,我很需要这次涨薪。”她压低声音。“家里开销比你想的大。”', { trust: 1, close: 1 }]
            : ['“大家都一样,看结果吧。”她客气地笑了笑。', { close: 1 }],
          frank: ['“我们是对手。我只想说,不管谁赢,都得是公平比一次。”她愣了下,点了点头。', { trust: 1, v: { fairness: 1 } }],
          hard: ['“你那点方案,赢不了我。”她冷笑了一声。', { trust: -2, v: { selfish: 1 } }],
        }, '林舒');
      },
    },
    {
      id: 'tired',
      label: '“你最近好像很累”',
      cond: (s) => s.day >= 2 && !has(s, 'player', 's_lin_mother') && !s.flags.lin_found,
      run: (s, t) => {
        const tr = s.rel.lin.trust;
        const reveal = ['她沉默了一会儿。“我妈住院了。白天赶材料,下午去医院。公司那边我没说,别告诉别人。”', { trust: 1, close: 2, learn: ['s_lin_mother'], flags: { lin_told_mother: true }, v: { care: 1 } }];
        return pick(t, {
          gentle: tr >= 2 ? reveal : ['“没事,熬夜而已。”她笑着把话题合上了。', { close: 1 }],
          frank: tr >= 3 ? reveal : ['“我累不累,和你有什么关系?”她的语气硬了。', { trust: -1 }],
          hard: ['“别管我。”', { trust: -1 }],
        }, '林舒');
      },
    },
    {
      id: 'mother',
      label: '问问她母亲的情况',
      cond: (s) => has(s, 'player', 's_lin_mother') && s.flags.lin_told_mother && !s.flags.lin_found,
      run: (s, t) => pick(t, {
        gentle: ['“在做检查,医生说要观察。”她第一次在你面前红了眼眶。“谢谢你问。”', { trust: 1, close: 2, v: { care: 1 } }],
        frank: ['“有需要就说一声。别一个人扛着。”她点了点头,没说话。', { trust: 1, close: 1, flags: { lin_offered: true }, v: { care: 1 } }],
        hard: ['“你得想清楚,公司不会因为这个给你加分。”她脸色冷下来。', { trust: -2 }],
      }, '林舒'),
    },
    {
      id: 'help_offer',
      label: '提出帮她分担一点',
      cond: (s) => has(s, 'player', 's_lin_mother') && s.flags.lin_told_mother && !s.flags.lin_offered && s.day <= 5 && !s.flags.lin_found,
      run: (s, t) => pick(t, {
        gentle: ['“如果你周五前需要人帮忙看看格式,我可以。”她看了你一会儿。“……谢谢。”', { trust: 1, close: 1, flags: { lin_offered: true }, v: { care: 1 } }],
        frank: ['“我们是对手,但我不想靠你家里的事赢。”她轻声说:“这话,我记住了。”', { trust: 2, flags: { lin_offered: true }, v: { honesty: 1, fairness: 1 } }],
      }, '林舒'),
    },
    {
      id: 'bias',
      label: '问她:公司怎么看“请假”这件事',
      cond: (s) => s.flags.lin_told_mother && !s.flags.lin_bias_known && s.day <= 5 && !s.flags.lin_found,
      run: (s, t) => pick(t, {
        gentle: ['“上次会上,他说晋升看‘能全情投入的人’。”她苦笑。“他看的其实是谁一直在线。照顾家人的人,在他眼里就是投入不够。”', { trust: 1, close: 1, flags: { lin_bias_known: true }, v: { care: 1 } }],
        frank: ['“你觉得这公平吗?”她看着你。“我一个下午的缺席,和你一个下午的缺席,在他那里不是一回事。”', { trust: 1, flags: { lin_bias_known: true }, v: { fairness: 1 } }],
      }, '林舒'),
    },
    {
      id: 'feedback',
      label: '请她看看你的方案',
      cond: (s) => s.progress >= 30 && !s.flags.lin_feedback && s.day <= 5 && !s.flags.lin_found,
      run: (s, t) => {
        const tr = s.rel.lin.trust;
        if ((t === 'gentle' || t === 'frank') && tr >= 2) {
          return ['“第三部分逻辑有跳。”她指出几处。“我们是对手,但我不想看到好东西被糟蹋。”你欠了她一个人情。', { trust: 1, debt: 1, progress: 10, flags: { lin_feedback: true }, time: 30 }];
        }
        return pick(t, {
          gentle: ['“你是认真的?我们竞争同一个名额。”她婉拒了。', {}],
          frank: ['“你该找别人。”她摇头。', {}],
          hard: ['“你想白拿我的想法?”', { trust: -1 }],
        }, '林舒');
      },
    },
    {
      id: 'result',
      label: '聊聊晋升的结果',
      cond: (s) => s.day >= 6 && s.flags.promoResultSeen && !s.flags.lin_found,
      run: (s, t) => [resultLine(s), { trust: t === 'hard' ? -1 : 1 }],
    },
    {
      id: 'apology',
      label: '为附言的事道歉',
      cond: (s) => s.flags.lin_found && !s.flags.lin_apologized,
      run: (s, t) => pick(t, {
        gentle: ['你为那句话道了歉。她没有原谅你,但听完了。', { trust: 2, flags: { lin_apologized: true }, v: { honesty: 1, care: 1 } }],
        frank: ['“那句话是我故意写的。我想赢。”她沉默了很久。“……至少你没骗我。”', { trust: 3, flags: { lin_apologized: true }, v: { honesty: 2 } }],
        hard: ['“换成你,你不会吗?”她把门关上了。', { trust: -1, v: { selfish: 1 } }],
      }, '林舒'),
    },
  ],

  chen: [
    {
      id: 'greet',
      label: '打个招呼',
      run: (s, t) => {
        if (s.flags.chen_suspects && !s.flags.chen_confronted) {
          return ['“周姨说,有人进过我家。”他没有追问,但笑容淡了。', { flags: { chen_confronted: true } }];
        }
        return pick(t, {
          gentle: ['他从画板后抬头。“哦,是你。”他的笑有些勉强。', { trust: 1, close: 1 }],
          frank: ['“在画什么?”“约稿,下周交。”他苦笑。“自由职业,没人替我定下班时间。”', { trust: 1 }],
          hard: ['“成天窝在家里画,也能叫工作?”他的笑僵住了。', { trust: -1 }],
        }, '陈野');
      },
    },
    {
      id: 'couple',
      label: '“你和苏然最近怎么样?”',
      cond: (s) => s.day >= 2 && !has(s, 'player', 's_chen_offer'),
      run: (s, t) => {
        const tr = s.rel.chen.trust;
        const reveal = ['他叹了口气。“她拿到了深圳的 offer。她想让我一起去,可我……还没想好怎么开口。”', { trust: 1, close: 1, learn: ['s_chen_offer'] }];
        return pick(t, {
          gentle: tr >= 2 ? reveal : ['“挺好的。”他的目光躲开了。', { close: 1 }],
          frank: tr >= 1 ? reveal : ['“你们是不是在吵?”“……隔墙有耳啊。”他不太高兴。', { trust: -1 }],
          hard: ['“这是我们的事。”他的声音很硬。', { trust: -1 }],
        }, '陈野');
      },
    },
    {
      id: 'housework',
      label: '聊聊家务和钱的事',
      cond: (s) => s.day >= 2 && !s.flags.chen_talked_money,
      run: (s, t) => pick(t, {
        gentle: ['“她赚得比我多。”他挠挠头。“我妈在电话里问我,谁做饭谁洗衣。我说我做,她就说‘那你像什么样子’。”', { trust: 1, close: 1, flags: { chen_talked_money: true } }],
        frank: ['“你是想说我吃软饭?”他的脸红了一下。过一会儿他自己笑了:“……也许我自己就是这么想的。”', { close: 1, flags: { chen_talked_money: true }, v: { honesty: 1 } }],
        hard: ['“钱的事,轮不到你问。”', { trust: -1 }],
      }, '陈野'),
    },
    {
      id: 'send_off',
      label: '问他:苏然今天要走了,你想好了吗',
      cond: (s) => s.day === 7 && s.minute < 18 * 60 && !s.flags.talked_before_leave,
      run: (s, t) => pick(t, {
        gentle: ['他看着画板,许久才说:“我想去告诉她。”他把笔放下了。', { flags: { talked_before_leave: true }, trust: 1 }],
        frank: ['“别等到她下楼才说。”他深吸一口气,站了起来。', { flags: { talked_before_leave: true }, v: { honesty: 1 } }],
        hard: ['“你有完没完?”他把门推上了。', { trust: -1 }],
      }, '陈野'),
    },
    {
      id: 'fear',
      label: '问他真正担心的是什么',
      cond: (s) => has(s, 'player', 's_chen_offer') && !has(s, 'player', 's_chen_fear'),
      run: (s, t) => {
        const tr = s.rel.chen.trust;
        const reveal = ['他沉默了很久。“我爸说,男人不能跟着女人走。我嘴上说不信,心里……怕别人说我靠她养。”', { trust: 1, close: 2, learn: ['s_chen_fear'], v: { care: 1 } }];
        return pick(t, {
          gentle: tr >= 2 || s.flags.chen_talked_money ? reveal : ['“这个你别问了。”他摇头。', {}],
          frank: tr >= 3 ? reveal : ['“你问得太多了。”', { trust: -1 }],
          hard: ['“你是想看我出丑?”他转过身。', { trust: -2 }],
        }, '陈野');
      },
    },
    {
      id: 'advise_go',
      label: '劝他:跟她一起去',
      cond: (s) => has(s, 'player', 's_chen_offer') && !s.flags.chen_leaning_go,
      run: (s, t) => {
        const tr = s.rel.chen.trust;
        return pick(t, {
          gentle: ['“你们谁先走一步不重要,重要的是一起做这个决定。”他想了想。“……嗯。”', { trust: 1, flags: { chen_leaning_go: true }, v: { care: 1 } }],
          frank: tr >= 2
            ? ['“你在等一个没人会给你的许可。去不去,你自己负责。”他盯着画板,许久才点头。', { trust: 1, flags: { chen_leaning_go: true }, v: { honesty: 1 } }]
            : ['“你凭什么这么说?”他的声音高了。', { trust: -1 }],
          hard: tr >= 3
            ? ['“别躲了。”他苦笑。“你说得对,可你说话真难听。”', { flags: { chen_leaning_go: true } }]
            : ['“别躲了。”他脸色发白,让你出去。', { trust: -2 }],
        }, '陈野');
      },
    },
    {
      id: 'side_him',
      label: '附和他:“她该为这个家让一让”',
      cond: (s) => has(s, 'player', 's_chen_offer') && !s.flags.pushed_su_stay,
      run: () => ['“就是啊,不能总是她说了算。”陈野松了口气,像终于有人站到了他这边。', { trust: 2, flags: { pushed_su_stay: true }, v: { fairness: -2 } }],
    },
  ],

  su: [
    {
      id: 'greet',
      label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“你好呀,邻居。”她把一碟水果推过来。“陈野总说你人不错。”', { trust: 1, close: 1 }],
        frank: ['“你们这楼隔音不好吧?”她笑着挑眉。“抱歉,有时吵到你。”', { trust: 1 }],
        hard: ['“这是你家厨房?”她看了你一眼,没有回答。', { trust: -1 }],
      }, '苏然'),
    },
    {
      id: 'offer',
      label: '聊聊深圳的工作机会',
      cond: (s) => s.day >= 3,
      run: (s, t) => pick(t, {
        gentle: ['“我不想硬拉他走。我想他自己愿意。”她叹气。“可他什么都不说。”', { trust: 1, close: 1 }],
        frank: ['“你想要的和他想要的,都该被认真对待。”苏然盯着你,点了点头。', { trust: 1, v: { fairness: 1 } }],
        hard: ['“你是想教我怎么做?”她皱了眉。', { trust: -1 }],
      }, '苏然'),
    },
    {
      id: 'career',
      label: '聊聊她的工作',
      cond: (s) => s.day >= 3 && !s.flags.su_talked,
      run: (s, t) => pick(t, {
        gentle: ['“我一直是项目里唯一的女工程师。”她说。“被问最多的是‘什么时候安定下来’,没人问我想做什么。”', { trust: 1, close: 1, flags: { su_talked: true }, v: { care: 1 } }],
        frank: ['“你是不是也觉得,我该先稳住家里?”她直接问。你没有马上回答。她说:“谢谢你没有马上说‘是’。”', { trust: 1, flags: { su_talked: true }, v: { honesty: 1 } }],
        hard: ['“男人会被问这些吗?”她看着你。你答不上来。', { trust: -1, flags: { su_talked: true } }],
      }, '苏然'),
    },
    {
      id: 'farewell',
      label: '临走前,劝她和陈野当面把话说开',
      cond: (s) => s.day === 7 && s.minute < 18 * 60 && !s.flags.talked_before_leave_su,
      run: (s, t) => pick(t, {
        gentle: ['“好。”苏然点头。“我也不想带着没说完的话走。”', { flags: { talked_before_leave: true, talked_before_leave_su: true }, trust: 1, v: { care: 1 } }],
        frank: ['“你们俩都在等对方先开口。总得有一个人先说。”她笑了一下,眼眶有点红。', { flags: { talked_before_leave: true, talked_before_leave_su: true }, v: { honesty: 1 } }],
      }, '苏然'),
    },
    {
      id: 'relay',
      label: '转达陈野不敢说的顾虑',
      cond: (s) => has(s, 'player', 's_chen_fear') && !s.flags.su_knows_fear,
      run: (s, t) => {
        const base = { flags: { su_knows_fear: true, relay_told: true }, v: { honesty: 1, loyalty: -2 } };
        return pick(t, {
          gentle: ['苏然听完,红了眼眶。“他从来没跟我说过这些。”', { ...base, trust: 1, close: 1 }],
          frank: ['苏然沉默了很久。“谢谢你告诉我。可这些话,该他自己说。”', { ...base, trust: 1 }],
          hard: ['“你不该替他说。”苏然皱眉。“不过……我听进去了。”', { ...base, trust: -1 }],
        }, '苏然');
      },
    },
    {
      id: 'suggest_stay',
      label: '劝她:别走,留下来',
      cond: (s) => s.day >= 3 && !s.flags.pushed_su_stay_su,
      run: (s, t) => pick(t, {
        gentle: ['“我也舍不得。”苏然说。“但我留下的话,会一直想,是不是欠了他什么。”你的话让她更犹豫了。', { flags: { su_wavers: true, pushed_su_stay_su: true } }],
        frank: ['“你的工作难道不重要?还是只有他的重要?”她问。你没能回答。', { trust: -1, flags: { pushed_su_stay: true, pushed_su_stay_su: true } }],
        hard: ['“你们要是真在乎他,就别走。”“你没资格这么说。”', { trust: -2, flags: { pushed_su_stay: true, pushed_su_stay_su: true } }],
      }, '苏然'),
    },
  ],

  zhou: [
    {
      id: 'greet',
      label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“吃了没?”周姨递来一把瓜子。', { trust: 1, close: 1 }],
        frank: ['“周姨,楼里最近有什么事吗?”“你问对人了。”她笑了。', { trust: 1 }],
        hard: ['“管好你自己的事。”周姨哼了一声。', { trust: -1 }],
      }, '周姨'),
    },
    {
      id: 'gossip',
      label: '打听楼里的事',
      run: (s, t) => {
        if (t === 'hard' || t === 'avoid') return ['周姨摆摆手:“年轻人,别什么都问。”', { time: 5 }];
        const hints = [
          '',
          '“隔壁的陈家小伙子,说是自由职业,其实常年不出门。那个苏小姐一来,两人说话声音就大。”',
          '“林姑娘这两天老接电话,晚上九点多还压着嗓子说话。当心身体呀。”',
          '“陈家今晚大概又得吵。苏小姐在楼下站了半天才上来。”',
          '“林姑娘周三周五下午都出门,说是去客户那儿,回来一身消毒水味。”',
          '“今天是交材料的日子吧?我听林姑娘叹了好几回气。”',
          '“听说你们那个晋升结果出来了?”周姨眯眼打量你。',
          '“苏小姐今天要走啦。楼里又要空一间咯。”',
        ];
        return [hints[s.day] || '“今天没什么新鲜事。”', { trust: t === 'gentle' ? 1 : 0, time: 15 }];
      },
    },
    {
      id: 'key',
      label: '借备用钥匙',
      cond: (s) => s.flags.key_day !== s.day,
      run: (s, t) => {
        const tr = s.rel.zhou.trust;
        const give = ['“就一天啊,别给我惹事。”她把一串钥匙塞给你,压低声音:“还给我之前,别跟别人说。”', { debt: 1, flags: { key_day: s.day } }];
        return pick(t, {
          gentle: tr >= 2 ? give : ['“钥匙可不是谁都能借的。”她把抽屉关上了。', {}],
          frank: tr >= 3 ? give : ['“你想进谁家?”她眯起眼睛,没有借给你。', { trust: -1, v: { honesty: 1 } }],
          hard: ['“不行。”她把钥匙抓紧了。', { trust: -1 }],
        }, '周姨');
      },
    },
  ],
};

/** 当前可用的话题列表。含「把秘密告诉周姨」这类动态话题。 */
export function topicsFor(s, npcId) {
  const list = (TOPICS[npcId] || []).filter((tp) => !tp.cond || tp.cond(s));
  const out = list.map((tp) => ({ id: tp.id, label: tp.label }));
  if (npcId === 'zhou') {
    for (const id of s.knows.player) {
      const sec = SECRETS[id];
      if (sec && !has(s, 'zhou', id) && !s.told.includes(id)) {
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
    const sec = SECRETS[id];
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
  const tp = (TOPICS[npcId] || []).find((x) => x.id === topicId);
  if (!tp) return ['……', {}];
  return tp.run(s, tone);
}

/** 对话开场白。 */
export function openingLine(s, npcId) {
  const names = { lin: '林舒', chen: '陈野', su: '苏然', zhou: '周姨' };
  const tr = s.rel[npcId].trust;
  const mood = tr <= -1 ? '警惕' : tr <= 1 ? '客气' : tr <= 3 ? '放松' : '亲近';
  return `${names[npcId]}看向你。(${mood})`;
}

export function moodLabel(s, npcId) {
  const r = s.rel[npcId];
  const m = r.trust <= -1 ? '冷淡' : r.trust <= 1 ? '客气' : r.trust <= 3 ? '信任' : '亲近';
  return r.debt > 0 ? `${m} · 你欠她/他一个人情` : m;
}

/* ---------------- 可交互物件 ---------------- */
const SEARCH_NOTE = { v: { selfish: 1, honesty: -1 } };

export const OBJECTS = [
  {
    id: 'bed', loc: 'home', x: 70, y: 80,
    label: () => '睡觉',
    act: (s) => {
      if (s.day === 7 && s.minute < 18.5 * 60) return { title: '床', text: '天还没黑,这一周的事还没完。' };
      if (s.day < 7 && s.minute < 20 * 60) return { title: '床', text: '现在还不困。' };
      return { sleep: true };
    },
  },
  {
    id: 'laptop', loc: 'home', x: 190, y: 80,
    label: (s) => (s.flags.submitted ? '电脑(已提交)' : s.day === 5 ? '电脑(提交/工作)' : '电脑(工作 1 小时)'),
    act: (s) => {
      if (s.flags.submitted) return { title: '电脑', text: '材料已经提交。结果周六早上公布。' };
      if (s.day === 5) return { open: 'laptop' };
      return { work: true };
    },
  },
  {
    id: 'draft_lin', loc: 'lin', x: 410, y: 80,
    label: () => '偷看她的方案草稿',
    avail: (s) => !s.flags.copied_lin,
    act: (s, ctx) => {
      if (ctx.present.includes('lin')) return { title: '林舒的书桌', text: '林舒就在旁边,你没法动她的东西。' };
      return {
        title: '林舒的方案草稿',
        text: '电脑没锁。你看到她第二部分的思路,清晰、扎实,比你的好。你把关键点记在了脑子里。',
        fx: { progress: 8, v: { fairness: -2, honesty: -1, selfish: 1 }, flags: { copied_lin: true, searched_lin: true }, log: '你偷看了林舒的方案草稿,借用了她的思路。', time: 15 },
      };
    },
  },
  {
    id: 'desk_lin', loc: 'lin', x: 330, y: 150,
    label: () => '翻看抽屉',
    avail: (s) => true,
    act: (s, ctx) => {
      if (ctx.present.includes('lin')) return { title: '林舒的书桌', text: '林舒就在旁边,你不好翻她的东西。' };
      if (has(s, 'player', 's_lin_mother')) return { title: '抽屉', text: '里面是医院的缴费单和护工排班表,和你已经知道的一样。你把抽屉轻轻推了回去。' };
      return {
        title: '抽屉',
        text: '抽屉里压着一叠医院缴费单和一张护工排班表,日期是这一周,患者姓名那一栏写着她母亲的名字。你突然明白了她为什么下午总不在。',
        fx: { learn: ['s_lin_mother'], ...SEARCH_NOTE, flags: { searched_lin: true }, log: '你翻了林舒的抽屉。', time: 10, energy: -3 },
      };
    },
  },
  {
    id: 'desk_chen', loc: 'chen', x: 640, y: 80,
    label: () => '翻看速写本',
    act: (s, ctx) => {
      if (ctx.present.includes('chen')) return { title: '陈野的画桌', text: '陈野在屋里,你不好动他的东西。' };
      if (has(s, 'player', 's_chen_offer')) return { title: '速写本', text: '本子里全是同一个人的侧脸。最后一页只写了半行字:“我该怎么跟你说……”你合上了本子。' };
      return {
        title: '速写本',
        text: '本子里全是同一个人的侧脸。夹层里有一张深圳某公司的录用通知,收件人是苏然,日期是上周。最后一页只写了半行字:“我该怎么跟你说……”',
        fx: { learn: ['s_chen_offer'], ...SEARCH_NOTE, flags: { searched_chen: true }, log: '你翻了陈野的速写本。', time: 10 },
      };
    },
  },
  {
    id: 'door_lin', loc: 'hall', x: 366, y: 250,
    label: () => '贴近林舒的门听',
    act: (s) => {
      if (s.day === 2 && s.minute >= 21 * 60 && s.minute < 22.5 * 60) {
        if (has(s, 'player', 's_lin_mother')) return { title: '门边', text: '里面传来压低的说话声:“妈,我周三过去……不用担心钱。”和你已经知道的一样。', fx: { time: 10 } };
        return {
          title: '门边',
          text: '里面传来压低的声音:“妈,我周三下午过去……钱的事你别担心。”后面是长长的沉默,然后是一声很轻的吸气。',
          fx: { learn: ['s_lin_mother'], v: { selfish: 1 }, flags: { eavesdropped_lin: true }, time: 10 },
        };
      }
      return { title: '门边', text: '里面很安静。你站了一会儿,觉得自己有点可笑。', fx: { time: 10 } };
    },
  },
  {
    id: 'door_chen', loc: 'hall', x: 586, y: 250,
    label: () => '贴近陈野的门听',
    act: (s) => {
      if (s.day === 3 && s.minute >= 21 * 60 && s.minute < 22.5 * 60) {
        if (has(s, 'player', 's_chen_offer')) return { title: '门边', text: '苏然的声音:“你到底想不想去?”陈野没有回答。你已经知道他们在争什么。', fx: { time: 10 } };
        return {
          title: '门边',
          text: '苏然的声音:“深圳那边周日前要答复。你到底想不想去?”陈野没有回答。杯子被重重放下。',
          fx: { learn: ['s_chen_offer'], v: { selfish: 1 }, flags: { eavesdropped_chen: true }, time: 10 },
        };
      }
      return { title: '门边', text: '里面只有电视的低低声响。你站了一会儿,觉得自己有点可笑。', fx: { time: 10 } };
    },
  },
  {
    id: 'stove', loc: 'kitchen', x: 100, y: 380,
    label: () => '煮点东西(30 分钟)',
    act: (s, ctx) => {
      const who = ctx.present.filter((id) => ctx.locOf(id) === 'kitchen');
      const key = 'cook_' + s.day;
      const meals = s.used['meal_' + s.day] || 0;
      const gain = meals < 2 ? 15 : 0;
      if (who.length && !s.used[key + who[0]]) {
        const id = who[0];
        const n = NPC_INFO[id].name;
        return {
          title: '厨房',
          text: `你煮了一锅面。${n}端着碗坐到你旁边,两人聊了点无关紧要的事,气氛放松下来。`,
          fx: { time: 30, npc: id, close: 1, trust: 1, usedKey: key + id, energy: gain, meal: true },
        };
      }
      return { title: '厨房', text: gain ? '你煮了一碗面,安安静静吃完。' : '你今天已经吃过两顿了,没什么胃口。', fx: { time: 30, energy: gain, meal: true } };
    },
  },
  {
    id: 'sill', loc: 'stair', x: 900, y: 420,
    label: () => '在窗边站一会儿',
    act: (s) => ({
      title: '楼梯间的窗',
      text: s.day === 7 && s.minute >= 17.5 * 60 ? '楼下停着一辆出租车。有人在等。' : '窗外是对街的灯光。你想了想这一周发生的事。',
      fx: { time: 20, energy: 5 },
    }),
  },
];

/* ---------------- 提交材料选项 ---------------- */
export function submitOptions(s) {
  const opts = [];
  if (s.flags.lin_feedback) {
    opts.push({ id: 'credit', label: '提交,并在致谢中注明林舒的意见', desc: '你会更坦荡,但这等于把她的功劳写进了你的材料。' });
    opts.push({ id: 'plain', label: '提交,不特别说明', desc: '没人会知道你参考过她的意见。' });
  } else {
    opts.push({ id: 'plain', label: '如实提交自己的方案', desc: '没有额外动作。' });
  }
  if (s.rel.lin.trust >= 2) {
    opts.push({ id: 'help', label: '先花一小时帮林舒检查她的材料,再提交', desc: '她会更有把握,你自己会少一小时打磨。' });
  }
  if (has(s, 'player', 's_lin_mother')) {
    opts.push({ id: 'sabotage', label: '在附言里提到林舒“近期出勤不太稳定”', desc: '这句话是真的,但你知道背后的原因。' });
  }
  return opts;
}

/* ---------------- 结局 ---------------- */
export function buildEnding(s) {
  const sec = [];
  const f = s.flags;
  // 晋升
  let p;
  if (f.promoted) {
    if (f.sabotaged) p = '你拿到了晋升。通知邮件里没有一个字提到林舒,可你自己清楚那句附言的分量。';
    else if (f.copied_lin) p = '晋升通知到了。你在庆祝的酒桌上有点走神:方案里有一段,并不完全属于你。';
    else if (f.helped_lin) p = '你在帮过林舒之后,依然拿到了晋升。你没有觉得自己吃亏。';
    else p = '你靠自己的方案拿到了晋升。';
  } else if (f.helped_lin) p = '你没有拿到晋升。你帮林舒的那一小时也许就是差距,你不确定自己是否后悔。';
  else if (f.sabotaged) p = '你没有拿到晋升,而你还写过那句附言。';
  else p = '你没有拿到晋升。你只好问自己:这一周,哪些事是值得的。';
  sec.push({ title: '晋升', text: p });

  // 林舒
  const lt = s.rel.lin.trust;
  let l;
  if (f.lin_found && !f.lin_apologized) l = '林舒再没有和你说过话。你偶尔在走廊里遇到她,她把目光移向别处。';
  else if (f.lin_found) l = '林舒没有原谅你,但她在走廊里会点一下头。你知道这已经不容易。';
  else if (lt >= 4) l = '你和林舒成了会互相问候的朋友。你知道她母亲的病情,她知道你不会拿它做文章。';
  else if (lt >= 1) l = '你和林舒保持着体面的邻居关系。你们之间仍然隔着一个名额。';
  else l = '你和林舒之间,始终没有人伸出手。';
  if (f.searched_lin && !f.lin_found) l += ' 你翻过她东西的事,周姨大概已经替你“保管”了。';
  sec.push({ title: '林舒', text: l });

  // 陈野与苏然
  const outcome = chenSuOutcome(s);
  const cs = {
    together: '陈野拖着行李箱,跟着苏然下了楼。走之前他在你门上贴了一张速写,画的是这栋楼的窗口。',
    distance: '苏然一个人走了。陈野说他需要再想想,“半年以后再决定”。你不知道他们能否撑过去。',
    apart: '苏然走的时候,陈野没有下楼。那间房的灯连续几晚没有熄。',
  }[outcome];
  let c = cs;
  if (f.pushed_su_stay) c += ' 你曾对他们俩分别说过“该让一让”的话。事情的走向里有你的一部分。';
  if (f.relay_told) c += ' 你替陈野说出了他自己没说出口的话,他后来知道了。';
  sec.push({ title: '陈野与苏然', text: c });

  // 周姨
  const toldN = f.told_count || 0;
  sec.push({
    title: '周姨',
    text: toldN > 0 ? `楼里的人慢慢知道你嘴不严。周姨倒是更喜欢你了——你给了她${toldN}件可以聊的事。` : '周姨还是会往你手里塞一把瓜子,问你“吃了没”。',
  });

  // 画像
  const v = s.values;
  const entries = Object.entries(v).sort((a, b) => b[1] - a[1]);
  const top = entries[0];
  const low = entries[entries.length - 1];
  const titles = {
    honesty: ['把话说清楚的人', '你倾向于讲真话,也因此承担过说真话的代价。'],
    loyalty: ['守得住话的人', '你替别人守住了不少话,哪怕没有人知道。'],
    fairness: ['在意规则的人', '你在意比赛是否公平,哪怕公平会让你输。'],
    selfish: ['为自己打算的人', '你清楚自己想要什么,也愿意为此做一些别人不喜欢的事。'],
    care: ['照看别人的人', '你总是先看到别人的处境,即使这让你自己多花了时间。'],
  };
  const lowText = {
    honesty: '你在这一周里有过几次对人对己都没那么诚实的时刻。',
    loyalty: '你说出了别人托付给你的话。',
    fairness: '你为了结果,放过了一些本该守住的规则。',
    selfish: '你很少为自己多争一步。',
    care: '你不太把别人的难处当成自己的事。',
  };
  sec.push({
    title: '你是怎样的人',
    text: `「${titles[top[0]][0]}」。${titles[top[0]][1]} ${low[1] < 0 ? lowText[low[0]] : ''}`.trim(),
  });
  return { title: '一周之后', sections: sec, outcome, values: { ...v } };
}

export function chenSuOutcome(s) {
  const f = s.flags;
  let sc = 0;
  if (f.chen_leaning_go) sc += 2;
  if (f.su_knows_fear) sc += 2;
  if (f.pushed_su_stay) sc -= 2;
  if (f.su_wavers) sc -= 1;
  if (s.rel.chen.trust >= 3) sc += 1;
  if (f.talked_before_leave) sc += 1;
  return sc >= 3 ? 'together' : sc >= 1 ? 'distance' : 'apart';
}
