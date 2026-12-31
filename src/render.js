// 画面渲染:静态场景预渲染 + 动态人物、灯光、天气、镜头。
import * as World from './world.js';
import { NPC_INFO, NPC_IDS } from './shared.js';

const WW = World.W;
const WH = World.H;
const BLD = { x: 28, y: 28, w: 904, h: 484 };
const SEASON = { 1: 'spring', 2: 'summer', 3: 'autumn', 4: 'winter' };

/* ---------------- 工具 ---------------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = c(n >> 16), g = c((n >> 8) & 255), b = c(n & 255);
  return `rgb(${r},${g},${b})`;
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function box(ctx, x, y, w, h, col, r = 3, depth = 4) {
  // 带底边厚度和投影的家具块
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  rr(ctx, x + 2, y + 3, w, h + depth, r);
  ctx.fill();
  ctx.fillStyle = shade(col, -0.12);
  rr(ctx, x, y + depth, w, h, r);
  ctx.fill();
  ctx.fillStyle = col;
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  rr(ctx, x + 1, y + 1, w - 2, Math.min(4, h / 3), r);
  ctx.fill();
}

/* ---------------- 地板 ---------------- */
function planks(ctx, R, base, seed, vertical = false) {
  const r = rng(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(R.x, R.y, R.w, R.h);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(R.x, R.y, R.w, R.h);
  const ph = 11;
  if (!vertical) {
    for (let y = R.y, row = 0; y < R.y + R.h; y += ph, row++) {
      let x = R.x - r() * 60;
      while (x < R.x + R.w) {
        const len = 40 + r() * 50;
        ctx.fillStyle = shade(base, (r() - 0.5) * 0.08);
        ctx.fillRect(x, y, len, ph - 1);
        ctx.fillStyle = 'rgba(0,0,0,.18)';
        ctx.fillRect(x + len - 1, y, 1, ph);
        // 木纹
        ctx.fillStyle = 'rgba(0,0,0,.05)';
        ctx.fillRect(x + 4, y + 3 + r() * 4, len * 0.6, 1);
        x += len;
      }
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.fillRect(R.x, y + ph - 1, R.w, 1);
    }
  }
  ctx.restore();
}
function tiles(ctx, R, a, b, size) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(R.x, R.y, R.w, R.h);
  ctx.clip();
  for (let y = R.y, j = 0; y < R.y + R.h; y += size, j++) {
    for (let x = R.x, i = 0; x < R.x + R.w; x += size, i++) {
      ctx.fillStyle = (i + j) % 2 ? a : b;
      ctx.fillRect(x, y, size, size);
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,.15)';
  ctx.lineWidth = 1;
  for (let x = R.x; x < R.x + R.w; x += size) { ctx.beginPath(); ctx.moveTo(x + 0.5, R.y); ctx.lineTo(x + 0.5, R.y + R.h); ctx.stroke(); }
  for (let y = R.y; y < R.y + R.h; y += size) { ctx.beginPath(); ctx.moveTo(R.x, y + 0.5); ctx.lineTo(R.x + R.w, y + 0.5); ctx.stroke(); }
  ctx.restore();
}
function concrete(ctx, R, base, seed) {
  const r = rng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(R.x, R.y, R.w, R.h);
  for (let i = 0; i < R.w * R.h / 60; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)';
    ctx.fillRect(R.x + r() * R.w, R.y + r() * R.h, 1 + r() * 2, 1 + r() * 2);
  }
}
function rug(ctx, x, y, w, h, c1, c2) {
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  rr(ctx, x + 2, y + 2, w, h, 4); ctx.fill();
  ctx.fillStyle = c1;
  rr(ctx, x, y, w, h, 4); ctx.fill();
  ctx.strokeStyle = c2;
  ctx.lineWidth = 2;
  rr(ctx, x + 4, y + 4, w - 8, h - 8, 3); ctx.stroke();
  ctx.lineWidth = 1;
  rr(ctx, x + 8, y + 8, w - 16, h - 16, 2); ctx.stroke();
}
function innerShadow(ctx, R) {
  // 墙根阴影,增加纵深
  let g = ctx.createLinearGradient(0, R.y, 0, R.y + 14);
  g.addColorStop(0, 'rgba(0,0,0,.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(R.x, R.y, R.w, 14);
  g = ctx.createLinearGradient(R.x, 0, R.x + 8, 0);
  g.addColorStop(0, 'rgba(0,0,0,.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(R.x, R.y, 8, R.h);
  g = ctx.createLinearGradient(R.x + R.w, 0, R.x + R.w - 8, 0);
  g.addColorStop(0, 'rgba(0,0,0,.25)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(R.x + R.w - 8, R.y, 8, R.h);
}

/* ---------------- 家具 ---------------- */
function bed(ctx, x, y, w, h, blanket) {
  box(ctx, x, y, w, h, '#6b4f3a', 4, 5);
  ctx.fillStyle = '#efe9df';
  rr(ctx, x + 3, y + 3, w - 6, h - 6, 3); ctx.fill();
  ctx.fillStyle = '#ffffff';
  rr(ctx, x + 7, y + 6, w - 14, 13, 5); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.08)';
  ctx.fillRect(x + 9, y + 15, w - 18, 2);
  ctx.fillStyle = blanket;
  rr(ctx, x + 3, y + 24, w - 6, h - 27, 3); ctx.fill();
  ctx.fillStyle = shade(blanket, 0.12);
  ctx.fillRect(x + 3, y + 24, w - 6, 5);
  ctx.fillStyle = 'rgba(0,0,0,.08)';
  for (let i = 0; i < 3; i++) ctx.fillRect(x + 8 + i * ((w - 16) / 3), y + 32, 1, h - 38);
}
function desk(ctx, x, y, w, h, col = '#8a6a4e') {
  box(ctx, x, y, w, h, col, 2, 6);
}
function laptop(ctx, x, y) {
  ctx.fillStyle = '#2c2f38';
  rr(ctx, x, y, 22, 14, 2); ctx.fill();
  ctx.fillStyle = '#9fd3ff';
  ctx.fillRect(x + 2, y + 2, 18, 9);
  ctx.fillStyle = '#4a4f5c';
  rr(ctx, x - 2, y + 14, 26, 4, 1); ctx.fill();
}
function monitor(ctx, x, y) {
  ctx.fillStyle = '#23262e';
  rr(ctx, x, y, 28, 17, 2); ctx.fill();
  ctx.fillStyle = '#b8e0ff';
  ctx.fillRect(x + 2, y + 2, 24, 12);
  ctx.fillStyle = '#23262e';
  ctx.fillRect(x + 12, y + 17, 4, 4);
}
function papers(ctx, x, y, n, seed) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.translate(x + r() * 20, y + r() * 8);
    ctx.rotate((r() - 0.5) * 0.6);
    ctx.fillStyle = i % 3 ? '#f4f1ea' : '#fff7c9';
    ctx.fillRect(-6, -4, 12, 9);
    ctx.fillStyle = 'rgba(0,0,0,.15)';
    ctx.fillRect(-4, -2, 8, 1);
    ctx.fillRect(-4, 1, 6, 1);
    ctx.restore();
  }
}
function plant(ctx, x, y, s = 1) {
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(x + 1, y + 7 * s, 9 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b5653d';
  rr(ctx, x - 6 * s, y - 2 * s, 12 * s, 10 * s, 2); ctx.fill();
  const leaves = ['#3f8f4e', '#4fa85d', '#2f7a40'];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.fillStyle = leaves[i % 3];
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * 6 * s, y - 8 * s + Math.sin(a) * 5 * s, 6 * s, 3.5 * s, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#5cbf6b';
  ctx.beginPath(); ctx.arc(x, y - 9 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
}
function bookshelf(ctx, x, y, w, h, seed) {
  box(ctx, x, y, w, h, '#6d5240', 2, 4);
  const r = rng(seed);
  const cols = ['#c0504d', '#4f81bd', '#9bbb59', '#f2c14e', '#8064a2', '#e9e1d4'];
  const vertical = h > w;
  if (vertical) {
    for (let yy = y + 3; yy < y + h - 4; yy += 5) {
      ctx.fillStyle = cols[Math.floor(r() * cols.length)];
      ctx.fillRect(x + 2, yy, w - 4 - r() * 4, 4);
    }
  } else {
    for (let xx = x + 3; xx < x + w - 4; xx += 5) {
      ctx.fillStyle = cols[Math.floor(r() * cols.length)];
      ctx.fillRect(xx, y + 2, 4, h - 4 - r() * 4);
    }
  }
}
function sofa(ctx, x, y, w, h, col) {
  box(ctx, x, y, w, h, shade(col, -0.1), 6, 5);
  ctx.fillStyle = col;
  rr(ctx, x + 4, y + 8, w - 8, h - 10, 4); ctx.fill();
  ctx.fillStyle = shade(col, 0.1);
  rr(ctx, x + 6, y + 10, (w - 14) / 2, h - 14, 3); ctx.fill();
  rr(ctx, x + 8 + (w - 14) / 2, y + 10, (w - 14) / 2, h - 14, 3); ctx.fill();
}
function chair(ctx, x, y, col = '#7a5a40') {
  box(ctx, x - 6, y - 6, 12, 12, col, 3, 3);
}
function easel(ctx, x, y) {
  ctx.strokeStyle = '#7a5a40';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y + 30); ctx.lineTo(x + 12, y - 4); ctx.lineTo(x + 24, y + 30); ctx.stroke();
  ctx.fillStyle = '#fbf8f1';
  ctx.fillRect(x + 1, y, 22, 18);
  ctx.fillStyle = '#6fb0e0'; ctx.fillRect(x + 3, y + 2, 18, 7);
  ctx.fillStyle = '#e0b45a'; ctx.beginPath(); ctx.arc(x + 16, y + 5, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a9a5a'; ctx.fillRect(x + 3, y + 9, 18, 7);
  ctx.lineWidth = 1;
}
function stoveTop(ctx, x, y) {
  ctx.fillStyle = '#30343c';
  rr(ctx, x, y, 34, 20, 2); ctx.fill();
  for (const [dx, dy] of [[8, 6], [24, 6], [8, 14], [24, 14]]) {
    ctx.strokeStyle = '#6a707c';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x + dx, y + dy, 3.5, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.lineWidth = 1;
}
function sink(ctx, x, y) {
  ctx.fillStyle = '#c9d2dc';
  rr(ctx, x, y, 26, 16, 3); ctx.fill();
  ctx.fillStyle = '#8b97a5';
  rr(ctx, x + 3, y + 3, 20, 10, 3); ctx.fill();
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(x + 12, y - 3, 2, 5);
}
function fridge(ctx, x, y) {
  box(ctx, x, y, 26, 40, '#dfe5ea', 3, 5);
  ctx.fillStyle = '#b7c0c9';
  ctx.fillRect(x + 2, y + 14, 22, 1);
  ctx.fillRect(x + 20, y + 4, 2, 7);
  ctx.fillRect(x + 20, y + 18, 2, 10);
  ctx.fillStyle = '#e07a9a'; ctx.fillRect(x + 5, y + 20, 5, 5);
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(x + 11, y + 24, 5, 4);
}
function teaSet(ctx, x, y) {
  ctx.fillStyle = '#f0ebe0';
  ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9b48a';
  ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
  for (const dx of [-10, 10]) {
    ctx.fillStyle = '#f0ebe0';
    ctx.beginPath(); ctx.arc(x + dx, y + 4, 2.5, 0, Math.PI * 2); ctx.fill();
  }
}
function tv(ctx, x, y, w) {
  box(ctx, x, y, w, 14, '#4a3b30', 2, 4);
  ctx.fillStyle = '#15171c';
  rr(ctx, x + 4, y - 14, w - 8, 15, 2); ctx.fill();
  ctx.fillStyle = 'rgba(120,170,220,.25)';
  ctx.fillRect(x + 6, y - 12, w - 12, 11);
}
function keyBoard(ctx, x, y) {
  ctx.fillStyle = '#8a6a4e';
  rr(ctx, x, y, 44, 10, 2); ctx.fill();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = '#d9c27a';
    ctx.fillRect(x + 4 + i * 7, y + 4, 2, 6);
    ctx.beginPath(); ctx.arc(x + 5 + i * 7, y + 11, 1.6, 0, Math.PI * 2); ctx.fill();
  }
}
function stairs(ctx, x, y, w, n) {
  for (let i = 0; i < n; i++) {
    const yy = y + i * 14;
    const ww = w - i * 10;
    ctx.fillStyle = shade('#6d717c', -i * 0.03);
    ctx.fillRect(x + i * 10, yy, ww, 14);
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(x + i * 10, yy, ww, 2);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(x + i * 10, yy + 12, ww, 2);
  }
  // 扶手
  ctx.strokeStyle = '#a38363';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w - n * 10 + 8, y + n * 14); ctx.stroke();
  ctx.lineWidth = 1;
}
function bench(ctx, x, y, w) {
  box(ctx, x, y, w, 10, '#8a6a4e', 2, 4);
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  for (let i = 1; i < 4; i++) ctx.fillRect(x + (w / 4) * i, y, 1, 10);
}
function shoeRack(ctx, x, y) {
  box(ctx, x, y, 22, 8, '#6d5240', 1, 3);
  ctx.fillStyle = '#c0504d'; ctx.fillRect(x + 3, y + 2, 6, 3);
  ctx.fillStyle = '#e9e1d4'; ctx.fillRect(x + 12, y + 2, 6, 3);
}
function lampFixture(ctx, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.arc(x + 1, y + 1, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e9dcc0';
  ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff6da';
  ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
}
function noticeBoard(ctx, x, y) {
  ctx.fillStyle = '#9b7a52';
  rr(ctx, x, y, 48, 14, 2); ctx.fill();
  ctx.fillStyle = '#c9a676';
  ctx.fillRect(x + 2, y + 2, 44, 10);
  const pins = ['#fff', '#fff7c9', '#ffe0e0'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = pins[i % 3];
    ctx.fillRect(x + 4 + i * 11, y + 3, 8, 8);
    ctx.fillStyle = '#c0504d';
    ctx.beginPath(); ctx.arc(x + 8 + i * 11, y + 4, 1.2, 0, Math.PI * 2); ctx.fill();
  }
}
function paintSplats(ctx, x, y, seed) {
  const r = rng(seed);
  const cols = ['rgba(111,176,224,.35)', 'rgba(224,180,90,.35)', 'rgba(224,122,154,.3)', 'rgba(143,209,143,.3)'];
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = cols[i % 4];
    ctx.beginPath();
    ctx.ellipse(x + r() * 70, y + r() * 50, 2 + r() * 4, 1.5 + r() * 3, r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}
function wardrobe(ctx, x, y, w, h) {
  box(ctx, x, y, w, h, '#7a5d46', 2, 5);
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.fillRect(x + w / 2, y + 2, 1, h - 4);
  ctx.fillStyle = '#d9c27a';
  ctx.fillRect(x + w / 2 - 4, y + h / 2, 2, 5);
  ctx.fillRect(x + w / 2 + 3, y + h / 2, 2, 5);
}

/* ---------------- 静态场景 ---------------- */
const FLOORS = {
  home: (c, R) => planks(c, R, '#a77d57', 11),
  lin: (c, R) => planks(c, R, '#9c7766', 23),
  chen: (c, R) => concrete(c, R, '#7d8389', 37),
  zhou: (c, R) => tiles(c, R, '#cdb98f', '#c2ad83', 22),
  kitchen: (c, R) => tiles(c, R, '#e8e2d6', '#9aa5b1', 20),
  stair: (c, R) => concrete(c, R, '#80848f', 51),
  hall: (c, R) => planks(c, R, '#6e5643', 71),
};

function drawFurniture(c, chapter) {
  // 你的家
  bed(c, 46, 50, 54, 74, '#6f8fbf');
  desk(c, 158, 50, 82, 26);
  laptop(c, 178, 52);
  papers(c, 210, 56, 3, 3);
  rug(c, 112, 108, 96, 60, '#8a5a5a', '#d9b38c');
  desk(c, 136, 140, 28, 16, '#7a5d46');
  wardrobe(c, 46, 146, 44, 56);
  plant(c, 234, 194);
  plant(c, 236, 118, 0.8);
  // 林舒
  bed(c, 266, 50, 50, 72, '#c98aa0');
  desk(c, 376, 50, 86, 26);
  monitor(c, 396, 44);
  papers(c, 430, 56, 5, 7);
  desk(c, 304, 138, 56, 24, '#7a5d46');
  c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(310, 150, 44, 1); c.fillStyle = '#d9c27a'; c.fillRect(329, 153, 6, 2);
  bookshelf(c, 446, 98, 18, 80, 5);
  rug(c, 372, 120, 64, 46, '#5a6b8a', '#c9d2e0');
  plant(c, 278, 196, 0.9);
  // 陈野
  desk(c, 602, 50, 84, 26, '#9a7a5a');
  papers(c, 612, 54, 6, 11);
  easel(c, 500, 56);
  for (let i = 0; i < 3; i++) { c.fillStyle = ['#fbf8f1', '#e9e1d4', '#f4efe4'][i]; c.fillRect(538 + i * 7, 60 + i * 2, 5, 26); }
  sofa(c, 494, 150, 76, 34, '#5a7a8a');
  bed(c, 628, 128, 58, 74, '#d8c39a');
  paintSplats(c, 520, 100, 13);
  plant(c, 590, 194, 0.8);
  // 周姨
  desk(c, 716, 50, 84, 26, '#8a6a4e');
  teaSet(c, 770, 62);
  keyBoard(c, 840, 46);
  sofa(c, 712, 138, 56, 30, '#9a5a4a');
  desk(c, 776, 146, 44, 26, '#7a5d46');
  teaSet(c, 798, 158);
  tv(c, 850, 176, 52);
  plant(c, 894, 70);
  plant(c, 720, 196, 0.9);
  // 公共厨房
  desk(c, 46, 334, 196, 22, '#b9b2a6');
  stoveTop(c, 84, 335);
  sink(c, 158, 337);
  c.fillStyle = '#e07a2f'; c.beginPath(); c.arc(214, 344, 5, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#7ab55c'; c.beginPath(); c.arc(226, 346, 4, 0, Math.PI * 2); c.fill();
  fridge(c, 438, 334);
  desk(c, 300, 340, 90, 18, '#b9b2a6');
  desk(c, 52, 440, 116, 26, '#a89f90');
  box(c, 330, 412, 112, 52, '#9c7a56', 4, 6);
  for (const x of [348, 378, 408]) { chair(c, x + 6, 406); chair(c, x + 6, 474); }
  chair(c, 322, 438); chair(c, 450, 438);
  plant(c, 250, 488, 0.9);
  // 楼梯间
  stairs(c, 496, 340, 160, 7);
  bench(c, 740, 466, 110);
  c.fillStyle = '#6d5240'; rr(c, 866, 388, 40, 66, 3); c.fill();
  c.fillStyle = '#b5847a'; rr(c, 869, 391, 34, 60, 3); c.fill();
  plant(c, 890, 350);
  plant(c, 716, 360, 1.1);
  // 走廊
  const runnerY = 254;
  c.fillStyle = '#7a2f35';
  c.fillRect(56, runnerY, 840, 32);
  c.strokeStyle = '#c9a56a';
  c.lineWidth = 2;
  c.strokeRect(60, runnerY + 4, 832, 24);
  c.lineWidth = 1;
  for (let x = 72; x < 890; x += 24) { c.fillStyle = 'rgba(201,165,106,.25)'; c.fillRect(x, runnerY + 14, 10, 4); }
  for (const id of ['home', 'lin', 'chen', 'zhou']) shoeRack(c, World.LOCS[id].cx + 42, 224);
  plant(c, 54, 302, 1);
  plant(c, 898, 302, 1);
  if (chapter === 3) noticeBoard(c, 176, 222);
  else { c.fillStyle = '#9b7a52'; rr(c, 182, 222, 36, 12, 2); c.fill(); c.fillStyle = '#e9e1d4'; c.fillRect(186, 224, 12, 8); }
}

function buildStatic(chapter) {
  const S = 2;
  const cv = document.createElement('canvas');
  cv.width = WW * S;
  cv.height = WH * S;
  const c = cv.getContext('2d');
  c.scale(S, S);
  // 外墙
  c.fillStyle = 'rgba(0,0,0,.45)';
  rr(c, BLD.x + 6, BLD.y + 8, BLD.w, BLD.h, 8); c.fill();
  c.fillStyle = '#3b3f4a';
  rr(c, BLD.x, BLD.y, BLD.w, BLD.h, 6); c.fill();
  c.fillStyle = '#4b505d';
  rr(c, BLD.x + 2, BLD.y + 2, BLD.w - 4, BLD.h - 4, 5); c.fill();
  // 地板
  for (const id of [...World.ROOM_IDS, 'hall']) {
    const R = World.LOCS[id].rect;
    FLOORS[id](c, R);
  }
  // 门洞地面
  for (const id of World.ROOM_IDS) {
    const L = World.LOCS[id];
    const gy = L.side === 'up' ? L.rect.y + L.rect.h : L.rect.y - 8;
    planks(c, { x: L.door.x + 4, y: gy, w: L.door.w - 8, h: 8 }, '#6e5643', 91);
  }
  drawFurniture(c, chapter);
  for (const id of [...World.ROOM_IDS, 'hall']) innerShadow(c, World.LOCS[id].rect);
  // 墙面高光线
  c.strokeStyle = 'rgba(255,255,255,.07)';
  for (const id of [...World.ROOM_IDS, 'hall']) {
    const R = World.LOCS[id].rect;
    c.strokeRect(R.x - 0.5, R.y - 0.5, R.w + 1, R.h + 1);
  }
  return cv;
}

/* ---------------- 人物 ---------------- */
export const LOOKS = {
  player: { hair: '#2d2420', style: 'short', shirt: '#f1ede4', pants: '#3d4a63', skin: '#f2cda8' },
  lin: { hair: '#1d1a22', style: 'long', shirt: '#e07a9a', pants: '#3a3340', skin: '#f3d2b4' },
  chen: { hair: '#4a3426', style: 'messy', shirt: '#6fb0e0', pants: '#4a4f5c', skin: '#e8bf98' },
  su: { hair: '#2b1d16', style: 'pony', shirt: '#8fd18f', pants: '#33415a', skin: '#f1cfae' },
  zhou: { hair: '#bdb7ae', style: 'bun', shirt: '#e0b45a', pants: '#5a4a40', skin: '#e9c49f' },
  jiang: { hair: '#5a3f7a', style: 'bob', shirt: '#c79bf2', pants: '#2f3340', skin: '#f0cdab' },
  ma: { hair: '#1a1a1a', style: 'cap', shirt: '#f2a65a', pants: '#3a4a5a', skin: '#e6bb92' },
};
export function lookOf(id, s) {
  const L = { ...LOOKS[id] };
  if (id === 'jiang' && s && s.flags.jiang_pron === '他') L.style = 'short';
  return L;
}

/** 画一个 Q 版人物,脚底在 (x,y)。face: -1 左 1 右;phase: 走路相位;k: 缩放。 */
export function drawPerson(ctx, x, y, look, { face = 1, phase = 0, moving = false, k = 1, hot = false, me = false } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  const bob = moving ? Math.abs(Math.sin(phase)) * 1.6 : 0;
  const leg = moving ? Math.sin(phase) * 2.2 : 0;
  // 影子
  ctx.fillStyle = 'rgba(0,0,0,.32)';
  ctx.beginPath(); ctx.ellipse(0, 0, 9, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  if (hot || me) {
    ctx.strokeStyle = hot ? 'rgba(255,215,106,.9)' : 'rgba(255,255,255,.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.translate(0, -bob);
  // 腿
  ctx.fillStyle = look.pants;
  rr(ctx, -5, -9 + leg * 0.3, 4, 8 + leg, 1.5); ctx.fill();
  rr(ctx, 1, -9 - leg * 0.3, 4, 8 - leg, 1.5); ctx.fill();
  // 身体
  ctx.fillStyle = look.shirt;
  rr(ctx, -7, -20, 14, 13, 4); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  rr(ctx, -7, -12, 14, 5, 3); ctx.fill();
  // 手臂
  ctx.fillStyle = shade(look.shirt, -0.08);
  rr(ctx, -9, -19 - leg * 0.4, 3, 9, 1.5); ctx.fill();
  rr(ctx, 6, -19 + leg * 0.4, 3, 9, 1.5); ctx.fill();
  // 后发
  ctx.fillStyle = look.hair;
  if (look.style === 'long') { rr(ctx, -9, -30, 18, 20, 6); ctx.fill(); }
  if (look.style === 'pony') { ctx.beginPath(); ctx.ellipse(-face * 9, -27, 3.5, 6, -face * 0.4, 0, Math.PI * 2); ctx.fill(); }
  // 头
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.arc(0, -28, 8.5, 0, Math.PI * 2); ctx.fill();
  // 前发
  ctx.fillStyle = look.hair;
  ctx.beginPath();
  switch (look.style) {
    case 'bun':
      ctx.arc(0, -30, 8.8, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -39, 4.5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'messy':
      ctx.arc(0, -30, 9, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      for (const dx of [-6, -1, 4]) { ctx.beginPath(); ctx.moveTo(dx - 3, -36); ctx.lineTo(dx + 1, -41); ctx.lineTo(dx + 4, -35); ctx.fill(); }
      break;
    case 'cap':
      ctx.arc(0, -30, 9, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c0504d';
      ctx.beginPath(); ctx.arc(0, -31, 9, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(face > 0 ? 0 : -12, -32, 12, 3);
      break;
    case 'bob':
      ctx.arc(0, -29, 9.5, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
      rr(ctx, -10, -30, 4, 10, 2); ctx.fill();
      rr(ctx, 6, -30, 4, 10, 2); ctx.fill();
      break;
    case 'long':
      ctx.arc(0, -30, 9.2, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      break;
    default:
      ctx.arc(0, -30, 9, Math.PI * 0.98, Math.PI * 2.02); ctx.fill();
  }
  // 眼睛
  ctx.fillStyle = '#2a2230';
  const ex = face * 1.8;
  ctx.fillRect(ex - 4, -28, 2, 2.6);
  ctx.fillRect(ex + 2, -28, 2, 2.6);
  // 腮红
  ctx.fillStyle = 'rgba(230,120,120,.35)';
  ctx.beginPath(); ctx.arc(ex - 5, -24.5, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + 5, -24.5, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** 头像:画到一个小 canvas 上。 */
export function drawAvatar(cv, id, s) {
  const dpr = window.devicePixelRatio || 1;
  const size = cv.clientWidth || 56;
  cv.width = size * dpr;
  cv.height = size * dpr;
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  const col = id === 'player' ? '#8a93a8' : NPC_INFO[id].color;
  const g = c.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, shade(col, 0.15));
  g.addColorStop(1, shade(col, -0.25));
  c.fillStyle = g;
  c.beginPath(); c.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); c.fill();
  c.save();
  c.beginPath(); c.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2); c.clip();
  drawPerson(c, size / 2, size * 1.18, lookOf(id, s), { k: size / 30 });
  c.restore();
}

/* ---------------- 天空与季节 ---------------- */
const SKY = {
  spring: ['#9fd3f0', '#d6eefa'],
  summer: ['#6fbdf2', '#c4e6fb'],
  autumn: ['#9ab8d6', '#f1d6a8'],
  winter: ['#b5c4d4', '#e6edf3'],
};
function skyColors(season, h) {
  const [d1, d2] = SKY[season];
  if (h < 5 || h >= 20.5) return ['#070b1f', '#141a3a'];
  if (h < 7) return ['#2a3160', '#f0a070'];
  if (h < 17) return [d1, d2];
  if (h < 19) return ['#4a5a9a', '#f4a26a'];
  return ['#141a3a', '#3a2f5a'];
}
export function darkness(h) {
  if (h < 5) return 0.66;
  if (h < 7) return 0.66 - (h - 5) * 0.33;
  if (h < 17) return 0;
  if (h < 19.5) return (h - 17) * 0.2;
  if (h < 21) return 0.5 + (h - 19.5) * 0.08;
  return 0.62;
}

/* ---------------- 渲染器 ---------------- */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  const lctx = light.getContext('2d');
  let staticLayer = null;
  let staticKey = '';
  const cam = { x: 0, y: 0, k: 1, init: false };
  const anim = {};
  let particles = [];
  let partSeason = '';
  let W = 0, H = 0, dpr = 1;
  const view = { top: 64, bottom: 0 };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    light.width = canvas.width;
    light.height = canvas.height;
  }

  function targetScale() {
    const portrait = H > W;
    const availH = H - view.top - view.bottom;
    return Math.min(availH / (WH - 20), W / (portrait ? 390 : 960), 2.2);
  }

  function updateCamera(s, dt, snap) {
    const k = targetScale();
    const vw = W / k;
    const vh = (H - view.top - view.bottom) / k;
    let tx = vw >= WW ? (WW - vw) / 2 : Math.max(0, Math.min(WW - vw, s.player.x - vw / 2));
    let ty = vh >= WH ? (WH - vh) / 2 : Math.max(0, Math.min(WH - vh, s.player.y - vh / 2));
    if (snap || !cam.init) { cam.x = tx; cam.y = ty; cam.init = true; }
    else {
      const a = 1 - Math.exp(-dt * 6);
      cam.x += (tx - cam.x) * a;
      cam.y += (ty - cam.y) * a;
    }
    cam.k = k;
  }

  const toScreen = (x, y) => ({ x: (x - cam.x) * cam.k, y: (y - cam.y) * cam.k + view.top });
  const toWorld = (sx, sy) => ({ x: sx / cam.k + cam.x, y: (sy - view.top) / cam.k + cam.y });

  function worldTransform() {
    ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, -cam.x * cam.k * dpr, (view.top - cam.y * cam.k) * dpr);
  }

  function ensureParticles(season) {
    if (partSeason === season) return;
    partSeason = season;
    const r = rng(season.length * 99);
    const n = season === 'winter' ? 140 : season === 'summer' ? 40 : 70;
    particles = Array.from({ length: n }, () => ({ x: r(), y: r(), v: 0.3 + r() * 0.7, p: r() * 6.28, s: 0.6 + r() * 0.8 }));
  }

  function drawBackdrop(s, h, season, t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [a, b] = skyColors(season, h);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 远处城市剪影
    const base = toScreen(0, WH).y + 30;
    ctx.fillStyle = h < 6 || h > 19 ? 'rgba(10,12,30,.65)' : 'rgba(40,50,80,.22)';
    const r = rng(7);
    for (let x = -20; x < W + 40; x += 30 + r() * 30) {
      const hh = 80 + r() * 160;
      ctx.fillRect(x, Math.max(base - hh - 200, 0) + 200 - hh * 0.2, 26 + r() * 30, H);
    }
    // 地面
    const gy = toScreen(0, WH - 10).y;
    ctx.fillStyle = { spring: '#5f7f4f', summer: '#4f7a3f', autumn: '#8a6a3f', winter: '#d9dee4' }[season];
    ctx.globalAlpha = h < 6 || h > 19 ? 0.35 : 0.8;
    ctx.fillRect(0, gy, W, H - gy);
    ctx.globalAlpha = 1;
  }

  function drawWeather(season, h, t) {
    ensureParticles(season);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 只画在楼外
    const b0 = toScreen(BLD.x, BLD.y);
    const b1 = toScreen(BLD.x + BLD.w, BLD.y + BLD.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.rect(b0.x, b0.y, b1.x - b0.x, b1.y - b0.y);
    ctx.clip('evenodd');
    const night = h < 6 || h > 19;
    for (const p of particles) {
      let x, y;
      if (season === 'winter') {
        y = ((p.y + t * 0.04 * p.v) % 1) * H;
        x = (p.x * W + Math.sin(t * p.v + p.p) * 14) % W;
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.beginPath(); ctx.arc(x, y, 1.3 * p.s + 0.4, 0, Math.PI * 2); ctx.fill();
      } else if (season === 'spring') {
        y = ((p.y + t * 0.03 * p.v) % 1) * H;
        x = ((p.x + t * 0.015 * p.v) % 1) * W;
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * p.v + p.p);
        ctx.fillStyle = 'rgba(255,190,210,.85)';
        ctx.beginPath(); ctx.ellipse(0, 0, 3 * p.s, 1.8 * p.s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (season === 'autumn') {
        y = ((p.y + t * 0.035 * p.v) % 1) * H;
        x = (p.x * W + Math.sin(t * 0.8 * p.v + p.p) * 30 + W) % W;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * p.v + p.p) * 1.5);
        ctx.fillStyle = ['rgba(214,120,48,.9)', 'rgba(196,72,40,.85)', 'rgba(226,170,60,.9)'][Math.floor(p.p) % 3];
        ctx.beginPath(); ctx.ellipse(0, 0, 4 * p.s, 2.2 * p.s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (night) {
        x = (p.x * W + Math.sin(t * 0.5 * p.v + p.p) * 20 + W) % W;
        y = (p.y * H + Math.cos(t * 0.4 * p.v + p.p) * 16 + H) % H;
        const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 * p.v + p.p));
        ctx.fillStyle = `rgba(220,255,140,${a})`;
        ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawWindows(season, h) {
    const [a, b] = skyColors(season, h);
    const wins = [];
    for (const id of ['home', 'lin', 'chen', 'zhou']) { const R = World.LOCS[id].rect; wins.push([R.x + 40, BLD.y, 56, 12], [R.x + R.w - 96, BLD.y, 56, 12]); }
    for (const id of ['kitchen', 'stair']) { const R = World.LOCS[id].rect; wins.push([R.x + 60, R.y + R.h, 70, 12], [R.x + R.w - 130, R.y + R.h, 70, 12]); }
    wins.push([BLD.x + BLD.w - 12, 380, 12, 70]);
    for (const [x, y, w, hh] of wins) {
      const g = ctx.createLinearGradient(x, y, x, y + hh);
      g.addColorStop(0, a); g.addColorStop(1, b);
      ctx.fillStyle = '#2a2d36';
      ctx.fillRect(x - 2, y - 1, w + 4, hh + 2);
      ctx.fillStyle = g;
      ctx.fillRect(x, y + 1, w, hh - 2);
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(x, y + 1, w, 1);
      ctx.fillStyle = '#2a2d36';
      if (w > hh) ctx.fillRect(x + w / 2 - 1, y, 2, hh); else ctx.fillRect(x, y + hh / 2 - 1, w, 2);
    }
  }

  function drawDoors(s, isLocked) {
    for (const id of World.ROOM_IDS) {
      const L = World.LOCS[id];
      const gy = L.side === 'up' ? L.rect.y + L.rect.h : L.rect.y - 8;
      const x = L.door.x + 4;
      const w = L.door.w - 8;
      if (isLocked(s, id)) {
        ctx.fillStyle = '#5a3d2a';
        ctx.fillRect(x, gy, w, 8);
        ctx.fillStyle = '#7a553a';
        ctx.fillRect(x + 1, gy + 1, w - 2, 6);
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.fillRect(x + w / 2 - 0.5, gy + 1, 1, 6);
        ctx.fillStyle = '#e8c86a';
        ctx.beginPath(); ctx.arc(x + w / 2 + 6, gy + 4, 1.6, 0, Math.PI * 2); ctx.fill();
        // 锁
        ctx.fillStyle = 'rgba(20,20,28,.75)';
        rr(ctx, x + w / 2 - 7, gy + (L.side === 'up' ? 10 : -14), 14, 12, 3); ctx.fill();
        ctx.fillStyle = '#e8c86a';
        ctx.fillRect(x + w / 2 - 3, gy + (L.side === 'up' ? 15 : -9), 6, 5);
        ctx.strokeStyle = '#e8c86a'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x + w / 2, gy + (L.side === 'up' ? 15 : -9), 2.2, Math.PI, 0); ctx.stroke();
      } else {
        // 打开的门板贴在一侧
        ctx.fillStyle = '#7a553a';
        if (L.side === 'up') ctx.fillRect(x - 3, gy - 20, 3, 22);
        else ctx.fillRect(x - 3, gy + 6, 3, 22);
        ctx.fillStyle = 'rgba(255,255,255,.06)';
        ctx.fillRect(x, gy + 3, w, 2);
      }
    }
  }

  function drawPartyLights(s, t) {
    if (!(s.chapter === 2 && s.day === 5 && s.minute >= 19.5 * 60 && s.minute < 23 * 60)) return;
    const pts = [];
    for (let i = 0; i <= 12; i++) pts.push([700 + i * 17, 340 + Math.sin(i / 12 * Math.PI) * 18]);
    ctx.strokeStyle = 'rgba(40,40,40,.7)';
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    const cols = ['#ffd76a', '#ff8a8a', '#8ad0ff', '#a8f0a0'];
    pts.forEach(([x, y], i) => {
      ctx.fillStyle = cols[i % 4];
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 3 + i);
      ctx.beginPath(); ctx.arc(x, y + 3, 2.6, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawMarkers(s, objs, target, t) {
    for (const o of objs) {
      if (o.avail && !o.avail(s)) continue;
      const hot = target && target.type === 'obj' && target.obj === o;
      const bob = Math.sin(t * 3 + o.x) * 1.5;
      const y = o.y - 14 + bob;
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(o.x, o.y + 1, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hot ? 'rgba(255,215,106,.95)' : 'rgba(255,248,230,.82)';
      ctx.beginPath(); ctx.arc(o.x, y, hot ? 9 : 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(o.x - 3, y + 6); ctx.lineTo(o.x + 3, y + 6); ctx.lineTo(o.x, y + 10); ctx.fill();
      ctx.font = `${hot ? 10 : 9}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ICON[o.id] || '✦', o.x, y + 0.5);
    }
  }

  function nameTag(x, y, text, col, hot) {
    ctx.font = '600 8px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = hot ? 'rgba(255,215,106,.95)' : 'rgba(18,20,28,.72)';
    rr(ctx, x - w / 2, y - 6, w, 12, 6); ctx.fill();
    ctx.fillStyle = hot ? '#2a2230' : col;
    ctx.fillText(text, x, y + 0.5);
  }

  function wrap(text, maxW) {
    const out = [];
    let line = '';
    for (const ch of text) {
      if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch;
    }
    if (line) out.push(line);
    return out.slice(0, 3);
  }
  function speech(x, y, text, t0) {
    const a = Math.min(1, t0 * 4);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = '7.5px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrap(text, 96);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12;
    const h = lines.length * 10 + 6;
    const bx = Math.max(4, Math.min(WW - w - 4, x - w / 2));
    const by = y - h - 6 - (1 - a) * 4;
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    rr(ctx, bx + 1, by + 2, w, h, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,253,246,.96)';
    rr(ctx, bx, by, w, h, 6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 3, by + h - 0.5); ctx.lineTo(x, by + h + 5); ctx.lineTo(x + 4, by + h - 0.5); ctx.fill();
    ctx.fillStyle = '#2a2632';
    lines.forEach((l, i) => ctx.fillText(l, bx + w / 2, by + 8 + i * 10));
    ctx.restore();
  }
  function floatText(x, y, text, color, age) {
    const a = Math.max(0, 1 - Math.max(0, age - 1.2) / 0.6);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = '700 8px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const yy = y - age * 14;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15,16,26,.8)';
    ctx.strokeText(text, x, yy);
    ctx.fillStyle = color;
    ctx.fillText(text, x, yy);
    ctx.restore();
  }

  function drawLighting(s, h, rooms) {
    const dark = darkness(h);
    if (dark <= 0.01) return;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, light.width, light.height);
    lctx.fillStyle = `rgba(8,10,30,${dark})`;
    lctx.fillRect(0, 0, light.width, light.height);
    lctx.globalCompositeOperation = 'destination-out';
    lctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, -cam.x * cam.k * dpr, (view.top - cam.y * cam.k) * dpr);
    const hole = (x, y, r, a) => {
      const g = lctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(0.6, `rgba(0,0,0,${a * 0.6})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath(); lctx.arc(x, y, r, 0, Math.PI * 2); lctx.fill();
    };
    for (const x of [150, 370, 590, 810]) hole(x, 270, 85, 0.85);
    for (const id of rooms) {
      const R = World.LOCS[id].rect;
      hole(R.x + R.w / 2, R.y + R.h / 2, Math.max(R.w, R.h) * 0.62, 0.92);
    }
    hole(s.player.x, s.player.y - 12, 48, 0.5);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(light, 0, 0);
    // 暖色灯光
    worldTransform();
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,190,110,${a})`);
      g.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    for (const x of [150, 370, 590, 810]) glow(x, 270, 60, 0.12 * dark);
    for (const id of rooms) { const R = World.LOCS[id].rect; glow(R.x + R.w / 2, R.y + R.h / 2, 110, 0.1 * dark); }
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame(s, api, dt, t) {
    if (!W) resize();
    const season = SEASON[s.chapter] || 'spring';
    const key = `${s.chapter}`;
    if (key !== staticKey) { staticLayer = buildStatic(s.chapter); staticKey = key; }
    updateCamera(s, dt, false);
    const h = s.minute / 60;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBackdrop(s, h, season, t);
    drawWeather(season, h, t);

    worldTransform();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(staticLayer, 0, 0, WW, WH);
    drawWindows(season, h);
    drawDoors(s, api.isLocked);
    drawPartyLights(s, t);
    for (const x of [150, 370, 590, 810]) lampFixture(ctx, x, 236);

    const target = s.mode === 'play' ? api.nearest(s) : null;
    drawMarkers(s, api.objects(s), target, t);

    // 人物按 y 排序
    const people = [];
    for (const id of NPC_IDS) {
      const n = s.npcs[id];
      if (n.visible) people.push({ id, x: n.x, y: n.y });
    }
    people.push({ id: 'player', x: s.player.x, y: s.player.y });
    people.sort((a, b) => a.y - b.y);
    const roomsLit = new Set();
    for (const p of people) {
      const a = anim[p.id] || (anim[p.id] = { x: p.x, y: p.y, face: 1, phase: 0, still: 0 });
      const dx = p.x - a.x;
      const dy = p.y - a.y;
      const sp = Math.hypot(dx, dy);
      if (Math.abs(dx) > 0.2) a.face = dx > 0 ? 1 : -1;
      if (sp > 0.15) { a.phase += sp * 0.22; a.still = 0; } else a.still += dt;
      a.x = p.x; a.y = p.y;
      const moving = a.still < 0.08;
      const hot = target && target.type === 'npc' && target.id === p.id;
      drawPerson(ctx, p.x, p.y, lookOf(p.id, s), { face: a.face, phase: a.phase, moving, hot, me: p.id === 'player' });
      const loc = World.locationOf(p.x, p.y);
      if (loc && loc !== 'hall') roomsLit.add(loc);
    }
    for (const p of people) {
      if (p.id === 'player') { nameTag(p.x, p.y - 48, '你', '#fff', false); continue; }
      const hot = target && target.type === 'npc' && target.id === p.id;
      nameTag(p.x, p.y - 48, NPC_INFO[p.id].name, NPC_INFO[p.id].color, hot);
      if (api.fresh(s, p.id)) {
        const by = p.y - 62 + Math.sin(t * 3 + p.x) * 1.2;
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        rr(ctx, p.x + 8, by - 6, 16, 11, 5); ctx.fill();
        ctx.beginPath(); ctx.moveTo(p.x + 10, by + 4); ctx.lineTo(p.x + 9, by + 8); ctx.lineTo(p.x + 14, by + 4); ctx.fill();
        ctx.fillStyle = '#5a6070';
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(p.x + 12 + i * 4, by - 0.5, 1.1, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    // 头顶气泡与飘字
    const posOf = (id) => (id === 'player' ? s.player : s.npcs[id] && s.npcs[id].visible ? s.npcs[id] : null);
    if (api.bubbles) for (const [id, b] of Object.entries(api.bubbles)) {
      const p = posOf(id);
      if (p) speech(p.x, p.y - 56, b.text, b.age);
    }
    if (api.floats) for (const f of api.floats) {
      const p = posOf(f.id);
      if (p) floatText(p.x, p.y - 58 - f.slot * 11, f.text, f.color, f.age);
    }
    // 走路目标点
    if (s.player.path && s.player.path.length) {
      const g = s.player.path[s.player.path.length - 1];
      ctx.strokeStyle = 'rgba(255,215,106,.8)';
      ctx.lineWidth = 1.5;
      const r = 5 + Math.sin(t * 6) * 1.5;
      ctx.beginPath(); ctx.ellipse(g.x, g.y, r, r * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1;
    }
    drawLighting(s, h, roomsLit);
  }

  return {
    resize,
    frame,
    toWorld,
    toScreen,
    view,
    snap: (s) => updateCamera(s, 0, true),
  };
}

const ICON = {
  bed: '🛏', laptop: '💻', draft_lin: '📄', desk_lin: '🗄', desk_chen: '📓', door_lin: '👂', door_chen: '👂',
  stove: '🍳', sill: '🪟', party: '🎉', notice: '📋', phone: '📞', meeting: '🗣', market: '🛒', feast: '🍲', table: '🍽',
};

/* ---------------- 标题画面 ---------------- */
export function drawTitle(cv, t) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b1030');
  g.addColorStop(0.6, '#2a2350');
  g.addColorStop(1, '#5a3a5a');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  const r = rng(3);
  for (let i = 0; i < 90; i++) {
    const a = 0.3 + 0.7 * Math.abs(Math.sin(t * (0.5 + r()) + i));
    c.fillStyle = `rgba(255,255,255,${a * 0.7})`;
    c.fillRect(r() * W, r() * H * 0.55, 1.2, 1.2);
  }
  // 远景楼群
  const r2 = rng(9);
  c.fillStyle = '#141633';
  for (let x = -10; x < W; x += 40 + r2() * 30) { const hh = 90 + r2() * 140; c.fillRect(x, H - hh - 40, 34 + r2() * 30, hh + 40); }
  // 主楼
  const bw = Math.min(300, W * 0.62), bh = Math.min(380, H * 0.5);
  const bx = W / 2 - bw / 2, by = H - bh - 20;
  c.fillStyle = '#272a40';
  c.fillRect(bx, by, bw, bh + 20);
  c.fillStyle = '#1d2033';
  c.fillRect(bx - 10, by - 10, bw + 20, 14);
  const cols = 4, rows = 5;
  const r3 = rng(21);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const wx = bx + 22 + i * ((bw - 44) / cols);
    const wy = by + 24 + j * ((bh - 40) / rows);
    const ww = (bw - 44) / cols - 18, wh = (bh - 40) / rows - 22;
    const seed = r3();
    const on = Math.sin(t * 0.35 + seed * 40) > -0.2;
    c.fillStyle = on ? (seed > 0.5 ? '#ffd27a' : '#ffb86a') : '#33374f';
    c.fillRect(wx, wy, ww, wh);
    if (on) { c.fillStyle = 'rgba(255,200,120,.18)'; c.fillRect(wx - 6, wy - 6, ww + 12, wh + 12); }
    c.fillStyle = '#272a40';
    c.fillRect(wx + ww / 2 - 1, wy, 2, wh);
  }
  c.fillStyle = '#ffcf7a';
  c.fillRect(W / 2 - 14, H - 54, 28, 34);
  c.fillStyle = '#0d0f1d';
  c.fillRect(0, H - 20, W, 20);
}
