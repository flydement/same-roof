// 地图与碰撞。画布 960x540,一层楼:上排 4 个房间,中间走廊,下排厨房和楼梯间。
export const W = 960;
export const H = 540;

const r = (x, y, w, h) => ({ x, y, w, h });

function mk(id, name, rect, side) {
  const cx = rect.x + rect.w / 2;
  const L = { id, name, rect, side, cx };
  if (side === 'up') {
    L.door = r(cx - 36, 204, 72, 24);
    L.doorIn = { x: cx, y: 188 };
    L.anchor = { x: cx, y: 110 };
  } else if (side === 'down') {
    L.door = r(cx - 36, 312, 72, 24);
    L.doorIn = { x: cx, y: 352 };
    L.anchor = { x: cx, y: 420 };
  }
  return L;
}

export const LOCS = {
  home: mk('home', '你的家', r(40, 40, 212, 172), 'up'),
  lin: mk('lin', '林舒的家', r(260, 40, 212, 172), 'up'),
  chen: mk('chen', '陈野的家', r(480, 40, 212, 172), 'up'),
  zhou: mk('zhou', '周姨的管理间', r(700, 40, 212, 172), 'up'),
  kitchen: mk('kitchen', '公共厨房', r(40, 328, 432, 172), 'down'),
  stair: mk('stair', '楼梯间', r(480, 328, 432, 172), 'down'),
  hall: { id: 'hall', name: '走廊', rect: r(40, 220, 872, 100), side: null, cx: 476 },
};

export const ROOM_IDS = ['home', 'lin', 'chen', 'zhou', 'kitchen', 'stair'];
export const CORRIDOR_Y = 270;

const inR = (R, x, y) => x >= R.x && x <= R.x + R.w && y >= R.y && y <= R.y + R.h;

/** 点 (x,y) 所在的逻辑位置 id;门洞算走廊。 */
export function locationOf(x, y) {
  for (const id of ROOM_IDS) if (inR(LOCS[id].rect, x, y)) return id;
  if (inR(LOCS.hall.rect, x, y)) return 'hall';
  for (const id of ROOM_IDS) if (inR(LOCS[id].door, x, y)) return 'hall';
  return null;
}

/** 单点是否可站。blocked(locId) 返回 true 表示该房门此刻上锁。 */
function pointOk(x, y, blocked) {
  if (inR(LOCS.hall.rect, x, y)) return true;
  for (const id of ROOM_IDS) {
    const L = LOCS[id];
    if (inR(L.rect, x, y)) return true;
    if (inR(L.door, x, y) && !(blocked && blocked(id))) return true;
  }
  return false;
}

/** 以 5px 半径的方框检测。 */
export function canStand(x, y, blocked) {
  const d = 5;
  return (
    pointOk(x - d, y - d, blocked) &&
    pointOk(x + d, y - d, blocked) &&
    pointOk(x - d, y + d, blocked) &&
    pointOk(x + d, y + d, blocked)
  );
}

/** NPC 在某个位置的站位,按 idx 错开,避免重叠。 */
export function spot(locId, idx) {
  const L = LOCS[locId];
  const ox = (idx % 2 ? 36 : -36) * (idx > 1 ? 1.5 : 1);
  const oy = idx > 1 ? 24 : -4;
  if (locId === 'hall') return { x: 360 + idx * 120, y: CORRIDOR_Y + (idx % 2 ? 14 : -14) };
  const a = L.anchor;
  return { x: a.x + ox, y: a.y + oy };
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
