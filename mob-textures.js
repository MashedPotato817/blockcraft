// 生物纹理：程序化生成（无外部贴图），像素风与方块纹理一致。
//
// v2 修复（针对此前结构性问题）：
//   - 每种物种按部位区分材质：头部 / 躯干 / 腿部，不再把同一张「脸部贴图」
//     套到头、身体、腿、喙以及立方体全部六个面上（否则身体长眼睛、鸡喙贴人脸）。
//   - 面部只出现在头部正面：头部使用标准 6 面 box UV atlas（3×2 格子），
//     正面格绘制五官，其余 5 格仅为纯色底。
//   - 材质不再同时设置贴图颜色与 color 乘色导致二次压暗：带贴图的部位用白色
//     base，纯色部位直接以颜色值作为 material.color（单一着色源）。

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';

const CELL = 16;          // 每格像素
const ATLAS_W = CELL * 3; // 48
const ATLAS_H = CELL * 2; // 32

// box UV 换位映射（与 THREE.BoxGeometry 的面序一致）：
//   FACE_ORDER = [px, nx, py, ny, pz, nz]（+x, -x, +y, -y, +z, -z）
// 返回 regions 表：键为面名，值为 UV 子矩形 {u0,v0,u1,v1}（UV 空间中 v 增 = 纹理向上）。
const FACE_ORDER = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];

// 依 3×2 格子（每格 16×16）安排 6 个面。正面 pz 放中央下格。
// UV = 像素矩形换算：u = x/ATLAS_W，v = 1 - (y+CELL)/ATLAS_H（画布顶即 v 顶）。
function uvRect(col, row) {
  const u0 = (col * CELL) / ATLAS_W, u1 = ((col + 1) * CELL) / ATLAS_W;
  const v0 = 1 - ((row + 1) * CELL) / ATLAS_H, v1 = 1 - (row * CELL) / ATLAS_H;
  return { u0, v0, u1, v1 };
}

// 标准 6 面 box 的 UV 区域表（前/后/右/左/顶/底）。
const BOX_REGIONS = {
  px: uvRect(2, 0), // right  （右上，纯底）
  nx: uvRect(0, 0), // left   （左上，纯底）
  py: uvRect(1, 0), // top    （中央上格，纯底）
  ny: uvRect(0, 1), // bottom （左下，纯底）
  pz: uvRect(1, 1), // front  （中央下格 = 面部）
  nz: uvRect(2, 1), // back   （右下，纯底）
};

// 将标准 BoxGeometry 的 UV 重映射到 6 面子矩形，使每一面只采样其对应格子。
// 对每个顶点按其既有默认 UV（0..1）线性映射进区域，天然保留盒子顶=纹理顶的朝向，
// 因此正面上的面部画法保持直立且不受 three 内部顶点顺序影响。
export function remapBoxUVs(geometry, regions = BOX_REGIONS) {
  const uv = geometry.attributes.uv.array; // 24 顶点 × 2
  for (let f = 0; f < 6; f++) {
    const r = regions[FACE_ORDER[f]];
    if (!r) continue;
    const base = f * 8; // 每面 4 顶点 × 2 分量
    for (let v = 0; v < 4; v++) {
      const defU = uv[base + v * 2], defV = uv[base + v * 2 + 1];
      uv[base + v * 2] = r.u0 + defU * (r.u1 - r.u0);
      uv[base + v * 2 + 1] = r.v0 + defV * (r.v1 - r.v0);
    }
  }
  geometry.attributes.uv.needsUpdate = true;
  return geometry;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function shade(hex, d) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  const mix = d < 0 ? 0 : 255, p = Math.min(1, Math.abs(d));
  return `rgb(${Math.round(r + (mix - r) * p)},${Math.round(g + (mix - g) * p)},${Math.round(b + (mix - b) * p)})`;
}

// 给一个正方形区域填充噪点底色（cell 左上角 = cx,cy；尺寸 = size）
function fillCellNoise(ctx, cx, cy, size, base, seed, amt) {
  const rng = mulberry32(seed);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    ctx.fillStyle = shade(base, (rng() - 0.5) * amt);
    ctx.fillRect(cx + x, cy + y, 1, 1);
  }
}

/* ---------- 五官画法（在 cell 内相对坐标绘制，0..15，画布顶 = 面部上方） ---------- */

function eyesOn(ctx, cx, cy, color = '#000000') {
  ctx.fillStyle = color;
  ctx.fillRect(cx + 4, cy + 4, 2, 2);
  ctx.fillRect(cx + 10, cy + 4, 2, 2);
}

function snoutOn(ctx, cx, cy, color) {
  ctx.fillStyle = color;
  ctx.fillRect(cx + 6, cy + 8, 4, 2);
}

// 各物种「正面」五官绘制（默认填充 base 色后仅替正面格作画）
function drawFace(ctx, cx, cy, kind, eyeColor = '#000000') {
  switch (kind) {
    case 'pig':
      eyesOn(ctx, cx, cy, eyeColor); snoutOn(ctx, cx, cy, '#c88090');
      break;
    case 'cow':
      eyesOn(ctx, cx, cy, eyeColor); snoutOn(ctx, cx, cy, '#3a2a18');
      break;
    case 'sheep':
      eyesOn(ctx, cx, cy, eyeColor); snoutOn(ctx, cx, cy, '#cfcfcf');
      break;
    case 'chicken':
      ctx.fillStyle = '#e03030'; ctx.fillRect(cx + 7, cy + 2, 3, 2); // 鸡冠
      eyesOn(ctx, cx, cy, eyeColor);
      ctx.fillStyle = '#e0a030'; ctx.fillRect(cx + 7, cy + 8, 3, 2); // 喙
      break;
    case 'zombie':
      eyesOn(ctx, cx, cy, eyeColor); snoutOn(ctx, cx, cy, '#2a5a2a');
      ctx.fillStyle = '#1a4a1a'; ctx.fillRect(cx + 3, cy + 9, 3, 1); // 伤痕
      break;
    case 'skeleton':
      ctx.fillStyle = '#1a1a1a'; ctx.fillRect(cx + 4, cy + 4, 3, 3); ctx.fillRect(cx + 9, cy + 4, 3, 3);
      ctx.fillRect(cx + 6, cy + 10, 1, 1); ctx.fillRect(cx + 9, cy + 10, 1, 1);
      break;
    case 'creeper':
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(cx + 4, cy + 5, 2, 2); ctx.fillRect(cx + 10, cy + 5, 2, 2);
      ctx.fillRect(cx + 5, cy + 8, 1, 2); ctx.fillRect(cx + 7, cy + 8, 2, 1); ctx.fillRect(cx + 9, cy + 8, 1, 2);
      break;
    case 'spider':
      ctx.fillStyle = '#e03030';
      ctx.fillRect(cx + 3, cy + 4, 1, 1); ctx.fillRect(cx + 5, cy + 3, 1, 1); ctx.fillRect(cx + 10, cy + 3, 1, 1); ctx.fillRect(cx + 12, cy + 4, 1, 1);
      ctx.fillRect(cx + 3, cy + 6, 1, 1); ctx.fillRect(cx + 5, cy + 7, 1, 1); ctx.fillRect(cx + 10, cy + 7, 1, 1); ctx.fillRect(cx + 12, cy + 6, 1, 1);
      break;
    case 'zombie_pigman':
      eyesOn(ctx, cx, cy, eyeColor); snoutOn(ctx, cx, cy, '#8a5a3a');
      break;
    case 'ghast':
      // 恶魂：闭眼成一条线 + 下方泪痕（简化，仍只在正面）
      ctx.fillStyle = '#a8a8a0'; ctx.fillRect(cx + 4, cy + 6, 8, 1);
      ctx.fillStyle = '#c0c0b8'; ctx.fillRect(cx + 6, cy + 9, 4, 3);
      break;
    case 'enderman':
      ctx.fillStyle = '#c04ad8'; ctx.fillRect(cx + 4, cy + 4, 2, 2); ctx.fillRect(cx + 10, cy + 4, 2, 2);
      break;
    default:
      eyesOn(ctx, cx, cy, eyeColor);
  }
}

/* ---------- 物种表 ---------- */
// base: 头部/身体基础色；leg：腿色；pattern：可选身体斑点图案。
const SPECIES = {
  pig:         { base: '#f0a0b0', leg: '#c88090', pattern: null },
  cow:         { base: '#5a3a28', leg: '#3a2a18', pattern: 'cow' },
  sheep:       { base: '#e8e8e8', leg: '#cfcfcf', pattern: null },
  chicken:     { base: '#f5f5f5', leg: '#e0a030', pattern: null },
  zombie:      { base: '#3a7a3a', leg: '#2a5a2a', pattern: null },
  skeleton:    { base: '#d8d8d8', leg: '#b8b8b8', pattern: null },
  creeper:     { base: '#4a9a3a', leg: '#3a7a2a', pattern: null },
  spider:      { base: '#2a2a2a', leg: '#1a1a1a', pattern: null },
  zombie_pigman: { base: '#e8a0a0', leg: '#8a5a3a', pattern: null },
  ghast:       { base: '#e8e8e0', leg: '#d8d8d0', pattern: null },
  enderman:    { base: '#1a1a1a', leg: '#101010', pattern: null },
};

// 生成头部 atlas：3×2 格，全部底色 + 正面格五官。返回 Canvas。
function drawHeadAtlas(kind) {
  const s = SPECIES[kind] || { base: '#888888', leg: '#777777', pattern: null };
  const c = document.createElement('canvas');
  c.width = ATLAS_W; c.height = ATLAS_H;
  const ctx = c.getContext('2d');
  const seed = hashSeed(kind);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      fillCellNoise(ctx, col * CELL, row * CELL, CELL, s.base, seed + row * 3 + col, 0.25);
    }
  }
  // 正面格（col=1,row=1）画五官
  drawFace(ctx, 1 * CELL, 1 * CELL, kind);
  return c;
}

// 生成身体纹理（可选图案）或返回 null（表示仅用纯色）。
function drawBody(kind) {
  const s = SPECIES[kind];
  const c = document.createElement('canvas');
  c.width = c.height = CELL;
  const ctx = c.getContext('2d');
  const seed = hashSeed(kind);
  if (s.pattern === 'cow') {
    // 牛斑块
    fillCellNoise(ctx, 0, 0, CELL, s.base, seed, 0.3);
    ctx.fillStyle = '#e8e8e8'; ctx.fillRect(2, 2, 4, 3); ctx.fillRect(10, 9, 4, 3);
  } else {
    fillCellNoise(ctx, 0, 0, CELL, s.base, seed, 0.2);
  }
  return c;
}

function hashSeed(kind) {
  let h = 0;
  for (let i = 0; i < kind.length; i++) h = (h * 31 + kind.charCodeAt(i)) | 0;
  return Math.abs(h) % 1000 + 1;
}

// 生成指定部位画布：head（atlas）/ body（单格可选图案）/ leg（纯色不需要画布）
export function mobCanvas(kind, part) {
  if (part === 'head') return drawHeadAtlas(kind);
  if (part === 'body') return drawBody(kind);
  return null;
}

// 物种信息（供外部读取身体/腿色）
export function mobSpecies(kind) {
  return SPECIES[kind] || { base: '#888888', leg: '#777777', pattern: null };
}

/* ---------- 纹理缓存（模块级单例） ---------- */
function canvasTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const textureCache = new Map();
export function mobTexture(kind, part = 'head') {
  const key = kind + ':' + part;
  let t = textureCache.get(key);
  if (!t) {
    const c = mobCanvas(kind, part);
    t = c ? canvasTexture(c) : null;
    textureCache.set(key, t);
  }
  return t;
}

// 单一着色源 white base（给带贴图的部位），避免贴图颜色 × color 二次压暗
export const WHITE = new THREE.Color(0xffffff);
