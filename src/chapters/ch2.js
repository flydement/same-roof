// 第二章 · 夏 · 裁员之周
import { NPC_INFO, SECRETS, pick, has, clamp, pr } from '../shared.js';
import { bed, stove, sill, baseSchedule } from './common.js';

const absent = (ctx, id) => !ctx.present.includes(id);

/* ---------------- 名单与日程 ---------------- */
function roster(s) {
  const r = ['lin', 'zhou', 'jiang', 'ma'];
  if (s.flags.chenSu !== 'together') r.push('chen');
  if (s.flags.chenSu === 'distance') r.push('su');
  return r;
}

function schedule(id, s) {
  const h = s.minute / 60;
  const between = (a, b) => h >= a && h < b;
  const d = s.day;
  const party = d === 5 && between(19.5, 23);
  if (party && id !== 'su') return 'stair';
  if (id === 'lin') {
    if ((d === 2 || d === 4) && between(15, 17.5)) return 'out';
    return baseSchedule(id, s);
  }
  if (id === 'su') {
    if (d === 6) return between(10, 18.5) ? 'chen' : between(18.5, 19.5) ? 'kitchen' : between(19.5, 23) ? 'chen' : 'out';
    if (d === 7) return between(7, 15) ? 'chen' : 'out';
    return 'out';
  }
  if (id === 'ma') {
    if (s.flags.ma_unemployed) {
      if (d === 6) return between(10, 12.5) ? 'hall' : 'out';
      if (d === 7) return between(12, 12.7) ? 'kitchen' : 'out';
      return 'out';
    }
    return baseSchedule(id, s);
  }
  return baseSchedule(id, s);
}

/* ---------------- 话题 ---------------- */
const dataLine = '近三个月的数据:\n林舒:业务产出 92,出勤 71%(多次下午外出)。\n小马:业务产出 61,出勤 100%,近两个月提升 8 分。\n上司备注:“留任优先考虑出勤和稳定性。”';

const TOPICS = {
  lin: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        if (s.flags.lin_found) return ['林舒看了你一眼,没有说话,把门关上了一半。', {}];
        return pick(t, {
          gentle: ['“热得睡不着。”林舒用文件夹给自己扇风。“你也是?”', { trust: 1, close: 1 }],
          frank: ['“最近怎么样?”“忙。”她苦笑。“公司那边的风声,你也听说了吧。”', { trust: 1 }],
          hard: ['“听说你现在挺风光。”林舒没接话,转身进了屋。', { trust: -1 }],
        }, '林舒');
      },
    },
    {
      id: 'rumor', label: '“听说公司要裁人”',
      cond: (s) => !s.flags.lin_found && !s.flags.c2_lin_scared,
      run: (s, t) => pick(t, {
        gentle: ['“我也听说了。”她小声说。“我最近请假多,如果按出勤算……”她没往下说。', { trust: 1, close: 1, flags: { c2_lin_scared: true }, v: { care: 1 } }],
        frank: ['“你会参与评估,对吗?”她直视着你。“我不要你许诺什么,只想知道是谁在看我的数据。”', { trust: 1, flags: { c2_lin_scared: true }, v: { honesty: 1 } }],
        hard: ['“别拿这事试探我。”', { trust: -1, flags: { c2_lin_scared: true } }],
      }, '林舒'),
    },
    {
      id: 'promise', label: '她问:你会替我说话吗',
      cond: (s) => s.flags.c2_lin_scared && s.rel.lin.trust >= 2 && !s.flags.promised_lin && !s.flags.lin_asked && s.day >= 3 && !s.flags.lin_found,
      run: (s, t) => pick(t, {
        gentle: ['“我会替你说话的。”你说。她松了口气,眼睛亮了一下。你知道自己说出口的,是一个很重的承诺。', { trust: 2, flags: { promised_lin: true, lin_asked: true }, v: { care: 1 } }],
        frank: ['“我不能保证结果。但我会看数据,不会只看出勤。”她沉默片刻,点了点头:“这样更好,至少是真话。”', { trust: 1, flags: { lin_asked: true }, v: { honesty: 2 } }],
        hard: ['“这是公事。”你说。她的表情一点点冷下来。', { trust: -2, flags: { lin_asked: true }, v: { selfish: 1 } }],
        avoid: ['你借口还有事,转身走了。她站在原地,看了你很久。', { trust: -1, flags: { lin_asked: true } }],
      }, '林舒'),
    },
    {
      id: 'mother2', label: '问问她母亲的情况',
      cond: (s) => has(s, 'player', 's_lin_mother') && s.flags.lin_told_mother && !s.flags.lin_found,
      run: (s, t) => pick(t, {
        gentle: ['“夏天病房闷,她总睡不好。”林舒说。“谢谢你还记得。”', { trust: 1, close: 1, v: { care: 1 } }],
        frank: ['“有什么我能帮上的,就直说。”她摇头,却笑了:“你已经帮了。别人只问我‘工作忙不忙’。”', { trust: 1, close: 1 }],
      }, '林舒'),
    },
    {
      id: 'after', label: '聊聊评估的结果',
      cond: (s) => s.day >= 6 && s.flags.c2_resultSeen && !s.flags.lin_found,
      run: (s, t) => {
        const f = s.flags;
        if (f.lin_unemployed) {
          if (f.c2_cut === 'lin' && f.promised_lin) return ['“你说过会替我说话。”她的声音很轻。“原来是这么替的。”', { trust: -3, v: { honesty: -1 } }];
          if (f.c2_cut === 'lin') return pick(t, {
            gentle: ['“我知道你也没办法。”她说,却没有看你。', { trust: -1 }],
            frank: ['“数据你看过了,对吗?”她盯着你。“那你知道我92分,还是写了我。”你没说话。', { trust: -2 }],
            hard: ['“公事公办,是吗。”她笑了一声,关上门。', { trust: -3 }],
          }, '林舒');
          return ['“我听说,你只交了数据。”她苦笑。“躲开的人,也算站队了。”', { trust: -1 }];
        }
        if (f.c2_cut === 'disclose') return pick(t, {
          gentle: ['“你把我妈的事写进了评估。”她看着你。“我保住了岗位,可那是我自己的事,我没让你替我说。”', { trust: 0, close: 1 }],
          frank: ['“你问过我吗?”她说。“……不过我留下了。谢谢你,也恨你一点。”', { trust: 1 }],
        }, '林舒');
        if (f.c2_cut === 'ma') return ['“我听说,走的是小马。”她低声说。“我松了口气,然后觉得自己很糟糕。”', { trust: 1, close: 1 }];
        return ['“没有人被裁,但每个人都被扣了时间。”她摇头。“你替我们挡了,值不值,我说不好。”', { trust: 2, v: { care: 0 } }];
      },
    },
  ],

  ma: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        if (s.flags.ma_unemployed) return pick(t, {
          gentle: ['小马低着头:“我收到邮件了。”他勉强笑了笑。“没事,你们也别太为难。”', { trust: 0 }],
          frank: ['“是你写的吗?”他问。你没有回避。他点了点头,没有再问。', { trust: 0, v: { honesty: 1 } }],
        }, '小马');
        return pick(t, {
          gentle: ['“前辈!”小马举起手里的冰咖啡。“热死了,你们这楼没空调吗?”', { trust: 1, close: 1 }],
          frank: ['“最近压力大吗?”“还行。”他挠头。“就是怕转正没希望。”', { trust: 1 }],
          hard: ['“少在这儿偷懒。”你说。他的笑容僵了一下。', { trust: -1 }],
        }, '小马');
      },
    },
    {
      id: 'advise', label: '指点他一下工作',
      cond: (s) => !s.flags.ma_unemployed && !s.flags.ma_mentored && s.day <= 5,
      run: (s, t) => pick(t, {
        gentle: ['你花了二十分钟,教他如何拆解问题。“原来是这样!”他飞快地记着。', { trust: 2, close: 1, time: 25, flags: { ma_mentored: true }, v: { care: 1 } }],
        frank: ['“你的问题是不会问‘为什么’。”你直接说。他脸红了,但认真听完了。', { trust: 1, time: 20, flags: { ma_mentored: true }, v: { honesty: 1 } }],
        hard: ['“这么简单的事还要我教?”他低头,再没有开口。', { trust: -2 }],
      }, '小马'),
    },
    {
      id: 'family', label: '问问他家里的情况',
      cond: (s) => !s.flags.ma_unemployed && !has(s, 'player', 's_ma_debt'),
      run: (s, t) => {
        const tr = s.rel.ma.trust;
        const reveal = ['他沉默了一阵。“我爸欠了钱。我每个月寄一半工资回去。所以……我真的不能丢掉这份工作。”', { trust: 1, close: 2, learn: ['s_ma_debt'], v: { care: 1 } }];
        return pick(t, {
          gentle: tr >= 2 ? reveal : ['“家里都挺好的。”他的笑有些勉强。', { close: 1 }],
          frank: tr >= 3 ? reveal : ['“我家的事不太方便说。”他躲开了。', {}],
        }, '小马');
      },
    },
    {
      id: 'warn', label: '悄悄提醒他:公司可能要裁人',
      cond: (s) => !s.flags.ma_warned && !s.flags.ma_unemployed && s.day <= 5,
      run: (s, t) => pick(t, {
        gentle: ['“有风声说要裁一个岗位。你最好先留意一下别的机会。”小马的脸一下白了。“……谢谢前辈。我今晚就更新简历。”', { trust: 2, flags: { ma_warned: true }, v: { loyalty: 1, honesty: -1 } }],
        frank: ['“我不该告诉你,但我告诉了。别说是我说的。”他重重点头。', { trust: 2, flags: { ma_warned: true }, v: { loyalty: 1, fairness: -1 } }],
      }, '小马'),
    },
    {
      id: 'plead', label: '他小声问:名单上……会是我吗',
      cond: (s) => s.day >= 4 && s.rel.ma.trust >= 2 && !s.flags.ma_asked && !s.flags.ma_unemployed,
      run: (s, t) => pick(t, {
        gentle: ['“我说不准。”你说。“但我会认真看你的情况。”他眼圈红了,没说话。', { trust: 1, flags: { ma_asked: true }, v: { care: 1 } }],
        frank: ['“有可能。”你说。他沉默了很久。“谢谢你没骗我。”', { trust: 1, flags: { ma_asked: true }, v: { honesty: 2 } }],
        hard: ['“别问我。这不是我能说的。”', { trust: -1, flags: { ma_asked: true } }],
      }, '小马'),
    },
    {
      id: 'after', label: '聊聊评估的结果',
      cond: (s) => s.flags.c2_resultSeen && s.day >= 6 && s.flags.ma_unemployed,
      run: (s, t) => {
        if (s.flags.ma_landed) return ['“我找到了一家小公司,下周入职。”他说。“幸好你提醒过我。”', { trust: 2, close: 1 }];
        return pick(t, {
          gentle: ['“我今天去报了一个培训班。”他苦笑。“你放心,我不会赖在你这里。”', { trust: 1 }],
          frank: ['“你写我,有依据吧。”他问。“我想知道,我哪里不行。”', { trust: 1, v: { honesty: 1 } }],
          hard: ['“你们这些人……”他没说完,走了。', { trust: -2 }],
        }, '小马');
      },
    },
  ],

  jiang: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        const p = pr(s);
        return pick(t, {
          gentle: [`天台小屋的门口堆着木料。${p}抬起头,笑着擦了擦手:“你是楼下的邻居吧?我是江黎,周姨的外甥${p === '他' ? '' : '女'}。”`, { trust: 1, close: 1 }],
          frank: [`“这些木料是做什么用的?”“给这栋楼做新的公共桌椅。”${p}笑了。“你是第一个问的。”`, { trust: 1, close: 1 }],
          hard: [`“这儿不是工地吧。”${p}看了你一眼,没有生气,但没再和你说话。`, { trust: -1 }],
        }, '江黎');
      },
    },
    {
      id: 'work', label: '问问江黎在做什么',
      cond: (s) => !s.flags.c2_jiang_work,
      run: (s, t) => pick(t, {
        gentle: [`“我做空间设计,也做木工。”${pr(s)}拍了拍手上的木屑。“把没人用的角落,变成人愿意待的地方。”`, { trust: 1, close: 1, flags: { c2_jiang_work: true } }],
        frank: [`“这个活儿赚钱吗?”${pr(s)}笑出声:“不怎么赚。但我喜欢。”`, { trust: 1, close: 1, flags: { c2_jiang_work: true }, v: { honesty: 1 } }],
      }, '江黎'),
    },
    {
      id: 'help', label: '帮忙搬木料(30 分钟,耗精力)',
      cond: (s) => s.day >= 2,
      run: (s, t) => [`你们一块一块地把木料搬到阴凉处。${pr(s)}说:“你比我想的靠谱。”`, { trust: 1, close: 2, time: 30, energy: -15, v: { care: 1 } }],
    },
    {
      id: 'about', label: '问问江黎为什么搬来这座城市',
      cond: (s) => s.rel.jiang.close >= 2 && !s.flags.c2_jiang_about,
      run: (s, t) => {
        const tr = s.rel.jiang.trust;
        return pick(t, {
          gentle: tr >= 2
            ? [`“以前的日子太满了,满到没空想自己要什么。”${pr(s)}看着远处的楼。“搬来,是想慢一点。”`, { trust: 1, close: 1, flags: { c2_jiang_about: true } }]
            : ['“说来话长。”江黎笑了笑。“以后吧。”', { close: 1 }],
          frank: tr >= 3
            ? [`“我离开是因为有人觉得,爱一个人就该替对方做所有决定。”${pr(s)}平静地说。“我不想再那样。”`, { trust: 1, close: 1, flags: { c2_jiang_about: true } }]
            : [`“你问得挺直接。”${pr(s)}挑了下眉。“再熟一点,我再说。”`, {}],
        }, '江黎');
      },
    },
    {
      id: 'ask_out', label: '约江黎晚上去天台看看',
      cond: (s) => s.rel.jiang.close >= 3 && s.day >= 5 && !s.flags.jiang_dated && !s.flags.jiang_pressured,
      run: (s, t) => {
        const r = s.rel.jiang;
        const p = pr(s);
        const ok = r.trust >= 2;
        return pick(t, {
          gentle: ok
            ? [`${p}想了想,笑了。“好。”你们坐在还没完工的栏杆边,没怎么说话,却不觉得尴尬。`, { trust: 1, close: 2, flags: { jiang_dated: true }, time: 60, v: { care: 1 } }]
            : [`${p}认真地看着你。“我喜欢和你聊天。可我想再慢一点,可以吗?”`, { close: 1 }],
          frank: ok || r.close >= 4
            ? [`“我想单独和你待一会儿。”你直说。${p}愣了愣,点头:“谢谢你直接问我。好。”`, { trust: 1, close: 2, flags: { jiang_dated: true }, time: 60, v: { honesty: 1 } }]
            : [`“我现在还不确定。”${p}说。“不过谢谢你直接说。”`, { close: 1 }],
          hard: [`“别说那么多了,你就答应吧。”你说。${p}退了半步:“我需要一点空间。”`, { trust: -2, flags: { jiang_pressured: true }, v: { selfish: 1 } }],
        }, '江黎');
      },
    },
  ],

  zhou: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“热不热?喝绿豆汤。”周姨递来一碗。“小黎在楼上修天台,你多照应。”', { trust: 1, close: 1 }],
        frank: ['“周姨,最近楼里有什么新鲜事?”“你问对人了。”她笑了。', { trust: 1 }],
        hard: ['“管好你自己的事。”周姨哼了一声。', { trust: -1 }],
      }, '周姨'),
    },
    {
      id: 'gossip', label: '打听楼里的事',
      run: (s, t) => {
        if (t === 'hard' || t === 'avoid') return ['周姨摆摆手:“年轻人,别什么都问。”', { time: 5 }];
        const hints = [
          '',
          '“小黎这孩子手巧,就是话少。以前在大城市被折腾得不轻。”',
          '“林姑娘这两天老是下午出门。小马那孩子倒是天天来找你们。”',
          '“小马是个实诚孩子,家里好像有难处,我看他中午总只吃一个馒头。”',
          '“听说公司要裁人了。你们这几个都在那一层,当心说话。”',
          '“今晚天台上有聚会,小黎做了凉面。去的人多,说话得留神。”',
          '“评估的结果出来了?这楼里的气氛,一下子就不一样。”',
          '“夏天快过去了。今年楼里人来人往,我这把年纪,看得多了。”',
        ];
        return [hints[s.day] || '“今天没什么新鲜事。”', { trust: t === 'gentle' ? 1 : 0, time: 15 }];
      },
    },
    {
      id: 'key', label: '借备用钥匙',
      cond: (s) => s.flags.key_day !== s.day,
      run: (s, t) => {
        const tr = s.rel.zhou.trust;
        const give = ['“就一天啊,别给我惹事。”她把一串钥匙塞给你。', { debt: 1, flags: { key_day: s.day } }];
        return pick(t, {
          gentle: tr >= 2 ? give : ['“钥匙可不是谁都能借的。”', {}],
          frank: tr >= 3 ? give : ['“你想进谁家?”她眯起眼睛,没有借给你。', { trust: -1, v: { honesty: 1 } }],
          hard: ['“不行。”', { trust: -1 }],
        }, '周姨');
      },
    },
  ],

  chen: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => {
        const out = s.flags.chenSu;
        const base = out === 'distance'
          ? ['“她这周六回来。”陈野笑了笑。“视频里看她,总觉得瘦了。”', { trust: 1, close: 1 }]
          : ['陈野停下笔。“最近天太热,画不下去。”他的眼神有些空。', { trust: 1, close: 1 }];
        return pick(t, { gentle: base, frank: ['“你和苏然现在怎么样?”他沉默了一会儿:“……在摸索。”', { trust: 1 }], hard: ['“还没想清楚?”他把门合上了。', { trust: -1 }] }, '陈野');
      },
    },
    {
      id: 'checkin', label: '问问他最近过得怎么样',
      cond: (s) => s.flags.chenSu === 'apart' && !s.flags.c2_chen_checked,
      run: (s, t) => pick(t, {
        gentle: ['“已经好几天没好好吃饭了。”他自嘲地笑。“你来了,我还是得做出个样子。”你陪他坐了一会儿。', { trust: 1, close: 2, time: 30, flags: { c2_chen_checked: true }, v: { care: 2 } }],
        frank: ['“你要不要找人聊聊?”他愣了一下:“……我不知道怎么开口。”', { trust: 1, flags: { c2_chen_checked: true }, v: { honesty: 1 } }],
      }, '陈野'),
    },
  ],

  su: [
    {
      id: 'greet', label: '打个招呼',
      run: (s, t) => pick(t, {
        gentle: ['“好久不见。”苏然拎着一袋水果。“深圳那边比这里还热。”', { trust: 1, close: 1 }],
        frank: ['“异地怎么样?”“累。”她直说。“但比我想的好一点。”', { trust: 1 }],
      }, '苏然'),
    },
  ],
};

/* ---------------- 物件 ---------------- */
const OBJECTS = [
  bed,
  {
    id: 'laptop', loc: 'home', x: 190, y: 80,
    label: (s) => (s.flags.c2_submitted ? '电脑(已提交)' : s.day === 5 ? '电脑(提交评估意见)' : s.flags.c2_data ? '电脑(数据已看过)' : '电脑(查看绩效数据)'),
    act: (s) => {
      if (s.flags.c2_submitted) return { title: '电脑', text: '评估意见已经提交。结果周六早上公布。' };
      if (s.day === 5) return { open: 'eval' };
      if (s.flags.c2_data) return { title: '电脑', text: '数据你已经看过了。周五提交意见。' };
      return { title: '绩效数据', text: dataLine, fx: { flags: { c2_data: true }, time: 60, energy: -15, log: '你查看了林舒和小马的绩效数据。' } };
    },
  },
  {
    id: 'party', loc: 'stair', x: 545, y: 450,
    label: () => '加入天台聚会',
    avail: (s) => s.day === 5 && s.minute >= 19.5 * 60 && s.minute < 23 * 60 && !s.flags.c2_party,
    act: (s) => ({ open: 'party' }),
  },
  stove,
  { ...sill, label: () => '在窗边站一会儿' },
];

/* ---------------- 事件 ---------------- */
function resolveCut(s, G) {
  const f = s.flags;
  f.c2_resultSeen = true;
  const cut = f.c2_cut || 'buck';
  let msg;
  if (cut === 'lin' || cut === 'buck') {
    f.lin_unemployed = true;
    s.rel.lin.trust = clamp(s.rel.lin.trust - (cut === 'lin' ? 3 : 1), -3, 6);
    if (cut === 'lin') s.money += 1000;
    msg = '邮件:本次精简岗位的是林舒。';
  } else if (cut === 'ma' || cut === 'disclose') {
    f.ma_unemployed = true;
    if (f.ma_warned) f.ma_landed = true;
    s.rel.ma.trust = clamp(s.rel.ma.trust - (cut === 'ma' ? 3 : 2), -3, 6);
    if (cut === 'ma') s.money += 500;
    msg = '邮件:本次精简岗位的是小马。';
  } else {
    f.c2_refused = true;
    s.money -= 1000;
    msg = '邮件:本季度不裁员,但全员工时与奖金下调。上司对你的意见“表示遗憾”。';
  }
  G.addLog(s, msg);
  G.toast(s, msg);
}

function submitEval(s, id, G) {
  const f = s.flags;
  f.c2_submitted = true;
  f.c2_cut = id;
  if (id === 'lin') {
    s.values.loyalty -= 1;
    s.values.selfish += 1;
    if (f.promised_lin) { s.values.honesty -= 2; f.broke_promise = true; }
    G.addLog(s, '你在评估意见里推荐精简林舒。');
  } else if (id === 'ma') {
    s.values.fairness += 1;
    s.values.care -= 1;
    G.addLog(s, '你在评估意见里推荐精简小马,依据是业务产出。');
  } else if (id === 'disclose') {
    s.values.care += 1;
    s.values.loyalty -= 2;
    f.lin_disclosed = true;
    G.addLog(s, '你在评估意见里说明了林舒缺勤的原因,没有问过她。');
  } else if (id === 'refuse') {
    s.values.care += 2;
    s.values.honesty += 1;
    G.addLog(s, '你拒绝给出名字,提议全员减薪减时。');
  } else {
    s.values.honesty -= 1;
    f.passed_buck = true;
    G.addLog(s, '你只提交了数据,没有给出推荐。');
  }
}

function partyChoice(s, id, G) {
  const f = s.flags;
  f.c2_party = true;
  f.c2_party_choice = id;
  if (id === 'laugh') {
    s.values.fairness -= 1;
    s.rel.ma.trust = clamp(s.rel.ma.trust + 1, -3, 6);
    s.rel.lin.trust = clamp(s.rel.lin.trust - 1, -3, 6);
    s.rel.jiang.trust = clamp(s.rel.jiang.trust - 1, -3, 6);
    G.addLog(s, '小马开了个让人不舒服的玩笑,你跟着笑了。');
  } else if (id === 'callout') {
    s.values.honesty += 1;
    s.values.fairness += 1;
    s.rel.ma.trust = clamp(s.rel.ma.trust - 1, -3, 6);
    s.rel.lin.trust = clamp(s.rel.lin.trust + 2, -3, 6);
    s.rel.jiang.close = clamp(s.rel.jiang.close + 1, 0, 6);
    G.addLog(s, '小马开了个玩笑,你当场说这样不合适。');
  } else {
    s.values.care += 0;
    G.addLog(s, '小马开了个玩笑,你举杯把话题岔开了。');
  }
  G.advanceMinutes(s, 30);
  G.showInfo(s, '天台', id === 'laugh'
    ? '几个人尴尬地笑了笑。林舒低下头,江黎悄悄把手里的杯子放下了。'
    : id === 'callout'
      ? '空气静了一秒。小马红着脸说“我开玩笑的”。林舒看了你一眼,江黎没说话,却往你这边挪了半步。'
      : '“来,干杯!”大家顺着台阶下了。有人松了口气,也有人没再说话。');
}

const EVENTS = [
  { id: 'cue_lin2', day: 2, at: 16 * 60, cue: true, text: '楼里很安静。林舒的门锁着,她下午出门了。' },
  { id: 'cue_party', day: 5, at: 19.5 * 60, cue: true, text: '天台传来笑声和碗碟声。江黎在办一个小聚会。' },
  { id: 'deadline', day: 5, at: 22 * 60, run: (s, G) => { if (!s.flags.c2_submitted) { submitEval(s, 'buck', G); G.toast(s, '截止了。你没有给出推荐,只提交了数据。'); } } },
  { id: 'result', day: 6, at: 8 * 60, run: resolveCut },
];

function open(s, kind, G) {
  if (kind === 'eval') {
    const f = s.flags;
    const seen = f.c2_data ? '你已经看过数据。' : '你还没看过绩效数据。';
    const choices = [
      { id: 'lin', label: '建议精简林舒', desc: `依据出勤率,符合上司的偏好。${seen}` },
      { id: 'ma', label: '建议精简小马', desc: `依据业务产出。${seen}` },
      { id: 'refuse', label: '拒绝给出名字,提议全员减薪减时', desc: '两个人都留下,你会让上司不满,并损失奖金。' },
      { id: 'buck', label: '只提交数据,不给推荐', desc: '把决定权留给上司。他的偏好你知道。' },
    ];
    if (has(s, 'player', 's_lin_mother')) {
      choices.splice(2, 0, { id: 'disclose', label: '说明林舒缺勤的原因(她母亲住院)并保住她,精简小马', desc: '你没有问过林舒是否愿意让公司知道。' });
    }
    choices.push({ id: 'cancel', label: '先不动', desc: '' });
    G.openChoice(s, { tag: 'eval', title: '评估意见', text: `${dataLine}\n\n上司要你在今晚 22:00 前提交意见。`, choices });
  } else if (kind === 'party') {
    G.openChoice(s, {
      tag: 'party', title: '天台聚会',
      text: '凉面、冰啤酒、挂在栏杆上的小灯串。酒过三巡,小马笑着对林舒说:“舒姐这么拼,难怪能做到现在。不过女的这么拼,以后家里怎么办啊?”桌边安静了一下,所有人都看向你。',
      choices: [
        { id: 'laugh', label: '跟着笑一笑,当作玩笑', desc: '气氛不会僵。' },
        { id: 'callout', label: '当场说:这话不合适', desc: '你会让小马难堪。' },
        { id: 'deflect', label: '举杯岔开话题', desc: '谁也没有被点名。' },
      ],
    });
  }
}

function handleModal(s, tag, id, G) {
  if (tag === 'eval') {
    if (id === 'cancel') return;
    submitEval(s, id, G);
    return G.showInfo(s, '已提交', '评估意见已经发出。结果周六早上公布。');
  }
  if (tag === 'party') partyChoice(s, id, G);
}

/* ---------------- 章节总结 ---------------- */
function summary(s) {
  const f = s.flags;
  const sec = [];
  const cut = f.c2_cut || 'buck';
  let t;
  if (cut === 'lin') t = f.broke_promise ? '你推荐精简林舒,而你曾对她说过会替她说话。她知道了。' : '你推荐精简林舒。理由是出勤,结果也是出勤,和上司的偏好完全一致。';
  else if (cut === 'ma') t = f.ma_landed ? '你推荐精简小马。因为你提醒过他,他提前找好了下家,代价小了一些。' : '你推荐精简小马。他每月要寄一半工资回去,你在评估里写下的是“业务产出”。';
  else if (cut === 'disclose') t = '你把林舒母亲的事写进了评估,她留下了,小马走了。你没有问过她愿不愿意被这样保护。';
  else if (cut === 'refuse') t = '你拒绝给出名字。没有人被裁,每个人都少拿了一部分钱,你的上司对你的态度变得冷淡。';
  else t = '你只交了数据。上司按他的偏好裁了林舒。你告诉自己这不是你的决定。';
  sec.push({ title: '裁员', text: t });

  let l;
  if (f.lin_unemployed) l = f.promised_lin && cut === 'lin' ? '林舒失去了工作,也失去了对你的信任。' : '林舒失去了工作。她还要继续照顾母亲,日子比以前难。';
  else if (f.lin_found) l = '林舒仍然不和你说话,但这次不是因为裁员。';
  else l = s.rel.lin.trust >= 3 ? '林舒保住了岗位。她在走廊里递给你一杯冰水,什么也没说。' : '林舒保住了岗位。你们之间依然保持距离。';
  sec.push({ title: '林舒', text: l });

  let m;
  if (f.ma_unemployed) m = f.ma_landed ? '小马离开了公司,下周去一家小公司入职。他说幸好有人提醒。' : '小马离开了公司,开始投简历。你再也没有在厨房里看到他中午只吃一个馒头的样子。';
  else m = f.c2_party_choice === 'callout' ? '小马留下了。聚会那件事之后,他对林舒客气了许多。' : '小马留下了,依然常来蹭你的冰咖啡。';
  sec.push({ title: '小马', text: m });

  const jr = s.rel.jiang;
  let j;
  if (f.jiang_pressured) j = `你把话说得太满了,江黎${pr(s)}需要时间。天台的灯还亮着,但${pr(s)}不再邀你上去。`;
  else if (f.jiang_dated) j = `你和江黎在没完工的天台栏杆边坐到很晚。${pr(s)}没说什么,但把一块新刨的木片留给了你。`;
  else if (jr.close >= 2) j = `你和江黎成了会互相打招呼的朋友。${pr(s)}说“下次再聊”,你们都知道这不是客套。`;
  else j = '江黎只是楼上忙碌的陌生人,你们之间还没有说得上话。';
  sec.push({ title: '江黎', text: j });

  const pc = { laugh: '天台聚会上,你笑了。林舒没有看你。', callout: '天台聚会上,你当场指出玩笑不合适。林舒后来给你递了一杯酒。', deflect: '天台聚会上,你岔开了话题。没有人被点名,也没有人被维护。' }[f.c2_party_choice] || '你没有去天台聚会。';
  sec.push({ title: '天台聚会', text: pc });
  return sec;
}

const metAll = (s, ids) => ids.filter((id) => s.flags['met_' + id]).length;
function tasks(s) {
  const f = s.flags;
  return [
    { text: '在电脑上查看林舒和小马的绩效数据', done: !!f.c2_data },
    { text: '认识天台的新住户江黎', done: !!f.met_jiang, hint: '江黎白天大多在楼梯间(天台入口)。' },
    { text: '周五 22:00 前提交评估意见', done: !!f.c2_submitted, hint: '周五用电脑提交。不提交就等于只交数据。' },
    { text: '周五 19:30 去楼梯间参加天台聚会', done: !!f.c2_party },
    { text: '周六早上查看评估结果', done: !!f.c2_resultSeen },
    { text: '周日 18:30 后上床,结束这一章', done: false },
  ];
}

export default {
  id: 2,
  tasks,
  season: '夏',
  title: '第二章 · 夏 · 裁员之周',
  sleepEnergy: 80,
  roster,
  schedule,
  topics: TOPICS,
  objects: OBJECTS,
  events: EVENTS,
  open,
  handleModal,
  summary,
  onStart: (s) => { s.energy = 100; },
  intro: (s) => {
    const who = s.flags.promoted ? '你因为上一章的晋升成为评估人之一' : '你因为熟悉项目,被上司点名参与评估';
    return `入夏了,热浪把老公寓烤得像蒸笼,空调坏了,楼里人都睡不好。\n\n公司要精简一个岗位,候选是林舒和小马。${who},周五 22:00 前要提交意见。\n\n天台来了一个新住户:周姨的外甥${s.flags.jiang_pron === '他' ? '' : '女'}江黎,正在修缮天台。\n\n夜里太热,睡觉只能恢复 80 精力。`;
  },
  goal: (s) => (s.day <= 5 ? '目标:周五 22:00 前提交评估意见。天台周五晚上有聚会。' : s.day === 6 ? '结果已公布。' : '周末的最后一天。'),
};
