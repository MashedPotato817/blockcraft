// 方块纹理：全部用 Canvas 程序化绘制，由 registry.js 的数据驱动生成材质。

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { B, BLOCKS } from './registry.js';

export { B, BLOCKS } from './registry.js';

const SIZE = 16;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// d 在 [-1,1]：正数向白色靠拢，负数向黑色靠拢
function shade(hex, d) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  const mix = d < 0 ? 0 : 255, p = Math.min(1, Math.abs(d));
  return `rgb(${Math.round(r + (mix - r) * p)},${Math.round(g + (mix - g) * p)},${Math.round(b + (mix - b) * p)})`;
}

function tex(painter) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const ctx = c.getContext('2d');
  painter(ctx);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function fillNoise(ctx, base, seed, amt) {
  const rng = mulberry32(seed);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    ctx.fillStyle = shade(base, (rng() - 0.5) * amt);
    ctx.fillRect(x, y, 1, 1);
  }
}

/* ---------------- 定制纹理（一次构建，多处复用） ---------------- */

const dirtT = tex(ctx => fillNoise(ctx, '#8b5a2b', 11, 0.5));

const grassTopT = tex(ctx => {
  fillNoise(ctx, '#62b23c', 5, 0.55);
  const rng = mulberry32(6);
  for (let k = 0; k < 8; k++) {
    ctx.fillStyle = shade('#4c9630', -0.15);
    ctx.fillRect(Math.floor(rng() * SIZE), Math.floor(rng() * SIZE), 2, 1);
  }
});

const grassSideT = tex(ctx => {
  const rng = mulberry32(9);
  for (let x = 0; x < SIZE; x++) {
    const depth = 2 + Math.floor(rng() * 3);
    for (let y = 0; y < SIZE; y++) {
      ctx.fillStyle = y < depth ? shade('#5aad38', (rng() - 0.5) * 0.5) : shade('#8b5a2b', (rng() - 0.5) * 0.45);
      ctx.fillRect(x, y, 1, 1);
    }
  }
});

const stoneT = tex(ctx => {
  fillNoise(ctx, '#8a9099', 17, 0.4);
  const rng = mulberry32(18);
  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = shade('#7d838c', -0.18);
    ctx.fillRect(Math.floor(rng() * SIZE), Math.floor(rng() * SIZE), 3 + Math.floor(rng() * 3), 3 + Math.floor(rng() * 3));
  }
});

const cobbleT = tex(ctx => {
  ctx.fillStyle = '#5f6064'; ctx.fillRect(0, 0, SIZE, SIZE);
  const rng = mulberry32(23);
  for (let k = 0; k < 16; k++) {
    const x = Math.floor(rng() * SIZE), y = Math.floor(rng() * SIZE);
    const w = 2 + Math.floor(rng() * 3), h = 2 + Math.floor(rng() * 3);
    ctx.fillStyle = shade('#85868b', (rng() - 0.5) * 0.5);
    ctx.fillRect(x, y, Math.min(w, SIZE - x), Math.min(h, SIZE - y));
  }
});

const sandstoneT = tex(ctx => {
  fillNoise(ctx, '#d3c196', 31, 0.25);
  ctx.fillStyle = shade('#e0d2aa', 0.1);
  for (let y = 3; y < SIZE; y += 4) ctx.fillRect(0, y, SIZE, 1);
});

const logSideT = tex(ctx => {
  fillNoise(ctx, '#7a5a35', 37, 0.35);
  const rng = mulberry32(38);
  for (let x = 0; x < SIZE; x += 2) {
    const off = Math.floor(rng() * 2);
    for (let y = off; y < SIZE; y += 3) { ctx.fillStyle = shade('#5d4327', -0.25); ctx.fillRect(x, y, 1, 1); }
  }
});

const logTopT = tex(ctx => {
  ctx.fillStyle = '#7a5a35'; ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = '#a9804c'; ctx.fillRect(1, 1, SIZE - 2, SIZE - 2);
  ctx.fillStyle = '#c2985e'; ctx.fillRect(3, 3, SIZE - 6, SIZE - 6);
  ctx.fillStyle = '#8a6538'; ctx.fillRect(5, 5, SIZE - 10, SIZE - 10);
  ctx.fillStyle = '#b08a52'; ctx.fillRect(7, 7, SIZE - 14, SIZE - 14);
});

const leavesT = tex(ctx => {
  fillNoise(ctx, '#2f6d2c', 41, 0.5);
  const rng = mulberry32(42);
  for (let k = 0; k < 12; k++) {
    ctx.fillStyle = shade('#4a943f', (rng() - 0.5) * 0.4);
    ctx.fillRect(Math.floor(rng() * SIZE), Math.floor(rng() * SIZE), 2, 2);
  }
});

const planksT = tex(ctx => {
  fillNoise(ctx, '#a67c43', 47, 0.25);
  ctx.fillStyle = shade('#7d5a2c', -0.3);
  for (let y = 3; y < SIZE; y += 4) ctx.fillRect(0, y, SIZE, 1);
  const rng = mulberry32(48);
  for (let x = 0; x < SIZE; x += 7) { ctx.fillStyle = shade('#8a6233', -0.15); ctx.fillRect(x + Math.floor(rng() * 2), 0, 1, SIZE); }
});

const brickT = tex(ctx => {
  ctx.fillStyle = '#cbb8a0'; ctx.fillRect(0, 0, SIZE, SIZE);
  const rng = mulberry32(53);
  for (let row = 0; row < 4; row++) {
    const off = (row % 2) ? 4 : 0;
    for (let col = 0; col < 2; col++) {
      const bx = col * 8 + off, by = row * 4;
      if (bx + 7 > SIZE) continue;
      ctx.fillStyle = shade('#9a4f3c', (rng() - 0.5) * 0.2);
      ctx.fillRect(bx + 1, by + 1, 6, 2);
    }
  }
});

const glassT = tex(ctx => {
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = 'rgba(210,235,245,0.12)'; ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = 'rgba(230,245,250,0.9)'; ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, SIZE - 1, SIZE - 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.moveTo(2, 10); ctx.lineTo(6, 6); ctx.moveTo(8, 12); ctx.lineTo(12, 8); ctx.stroke();
});

const waterT = tex(ctx => {
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = 'rgba(52,110,196,0.62)'; ctx.fillRect(0, 0, SIZE, SIZE);
  const rng = mulberry32(61);
  for (let k = 0; k < 8; k++) { ctx.fillStyle = 'rgba(120,170,225,0.4)'; ctx.fillRect(0, Math.floor(rng() * SIZE), SIZE, 1); }
});

const lavaT = tex(ctx => {
  fillNoise(ctx, '#d86a12', 71, 0.4);
  const rng = mulberry32(72);
  for (let k = 0; k < 8; k++) {
    ctx.fillStyle = shade('#ffd23e', (rng() - 0.5) * 0.3);
    ctx.fillRect(Math.floor(rng() * SIZE), Math.floor(rng() * SIZE), 2, 2);
  }
});

const obsidianT = tex(ctx => {
  fillNoise(ctx, '#1c1226', 49, 0.6);
  const rng = mulberry32(490);
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = shade('#2d1f3d', (rng() - 0.5) * 0.3);
    ctx.fillRect(Math.floor(rng() * SIZE), Math.floor(rng() * SIZE), 3, 3);
  }
});

const bookshelfT = tex(ctx => {
  fillNoise(ctx, '#a67c43', 47, 0.2);
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(0, 0, SIZE, 1); ctx.fillRect(0, SIZE - 1, SIZE, 1);
  ctx.fillRect(0, 0, 1, SIZE); ctx.fillRect(SIZE - 1, 0, 1, SIZE);
  const cols = ['#a83232', '#3546c8', '#4f7a2d', '#e7d83d', '#8b4fc4', '#1e9aa8'];
  const rng = mulberry32(470);
  for (let row = 0; row < 2; row++) for (let s = 0; s < 7; s++) {
    ctx.fillStyle = cols[(rng() * cols.length) | 0];
    ctx.fillRect(2 + s * 2, 2 + row * 6, 1, 5);
  }
});

const stoneBrickT = tex(ctx => {
  fillNoise(ctx, '#7f8185', 98, 0.15);
  ctx.fillStyle = shade('#7f8185', -0.25);
  for (let y = 0; y < SIZE; y += 4) ctx.fillRect(0, y, SIZE, 1);
  for (let y = 0; y < SIZE; y += 4) {
    const off = (y / 4) % 2 ? 4 : 0;
    for (let x = off; x < SIZE; x += 8) ctx.fillRect(x, y, 1, 4);
  }
});

const mossyCobbleT = tex(ctx => {
  ctx.fillStyle = '#5f6064'; ctx.fillRect(0, 0, SIZE, SIZE);
  const rng = mulberry32(48);
  for (let k = 0; k < 16; k++) {
    const x = Math.floor(rng() * SIZE), y = Math.floor(rng() * SIZE);
    const w = 2 + Math.floor(rng() * 3), h = 2 + Math.floor(rng() * 3);
    ctx.fillStyle = shade('#85868b', (rng() - 0.5) * 0.5);
    ctx.fillRect(x, y, Math.min(w, SIZE - x), Math.min(h, SIZE - y));
  }
  const m = mulberry32(480);
  for (let k = 0; k < 6; k++) {
    const x = Math.floor(m() * SIZE), y = Math.floor(m() * SIZE);
    ctx.fillStyle = shade('#5a8a3a', (m() - 0.5) * 0.3);
    ctx.fillRect(x, y, 2 + (m() * 2 | 0), 2 + (m() * 2 | 0));
  }
});

const craftingT = tex(ctx => {
  fillNoise(ctx, '#a67c43', 58, 0.2);
  ctx.fillStyle = shade('#7d5a2c', -0.3);
  for (let i = 1; i < 3; i++) { ctx.fillRect(i * 4, 0, 1, SIZE); ctx.fillRect(0, i * 4, SIZE, 1); }
  ctx.fillStyle = shade('#5a3f1e', -0.2);
  ctx.fillRect(0, 0, SIZE, 1); ctx.fillRect(0, SIZE - 1, SIZE, 1);
  ctx.fillRect(0, 0, 1, SIZE); ctx.fillRect(SIZE - 1, 0, 1, SIZE);
});

const furnaceT = tex(ctx => {
  fillNoise(ctx, '#7f8185', 61, 0.2);
  ctx.fillStyle = '#3a3b3d'; ctx.fillRect(3, 5, 10, 9);
  ctx.fillStyle = shade('#5f6064', 0.2); ctx.fillRect(3, 5, 10, 2);
  ctx.fillStyle = '#e7d83d'; ctx.fillRect(6, 10, 4, 2);
  ctx.fillStyle = '#e8781f'; ctx.fillRect(7, 11, 2, 2);
});

const chestT = tex(ctx => {
  fillNoise(ctx, '#a67c43', 54, 0.2);
  ctx.fillStyle = shade('#6b4a26', -0.2);
  ctx.fillRect(0, 7, SIZE, 2);
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(7, 7, 2, 3);
});

const bedT = tex(ctx => {
  fillNoise(ctx, '#c03232', 26, 0.2);
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, 5, SIZE);
});

const doorT = tex(ctx => {
  fillNoise(ctx, '#8a5a35', 64, 0.2);
  ctx.fillStyle = shade('#5d4327', -0.2);
  for (let x = 2; x < SIZE; x += 3) ctx.fillRect(x, 0, 1, SIZE);
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(2, 8, 2, 2);
});

const doorOpenT = tex(ctx => {
  fillNoise(ctx, '#a9804c', 650, 0.2);
  ctx.fillStyle = shade('#7a5a35', -0.2);
  for (let x = 2; x < SIZE; x += 3) ctx.fillRect(x, 0, 1, SIZE);
});

const trapdoorT = tex(ctx => {
  fillNoise(ctx, '#8a5a35', 96, 0.2);
  ctx.fillStyle = shade('#5d4327', -0.2);
  for (let x = 2; x < SIZE; x += 3) ctx.fillRect(x, 0, 1, SIZE);
  ctx.strokeStyle = shade('#3a2a18', -0.3);
  ctx.strokeRect(0.5, 0.5, SIZE - 1, SIZE - 1);
});

const trapdoorOpenT = tex(ctx => {
  fillNoise(ctx, '#a9804c', 961, 0.2);
  for (let y = 2; y < SIZE; y += 3) ctx.fillRect(0, y, SIZE, 1);
});

const fenceT = tex(ctx => {
  fillNoise(ctx, '#8a5a35', 85, 0.2);
  ctx.fillStyle = shade('#5d4327', -0.2);
  for (let x = 2; x < SIZE; x += 4) ctx.fillRect(x, 0, 1, SIZE);
  ctx.fillRect(0, 6, SIZE, 1);
  ctx.fillRect(0, 11, SIZE, 1);
});

const glowstoneT = tex(ctx => { fillNoise(ctx, '#e8c060', 89, 0.3); });

const portalT = tex(ctx => {
  ctx.fillStyle = 'rgba(120,60,200,0.7)'; ctx.fillRect(0, 0, SIZE, SIZE);
  const rng = mulberry32(90);
  for (let k = 0; k < 10; k++) {
    ctx.fillStyle = 'rgba(200,150,255,0.6)';
    ctx.fillRect((rng() * SIZE) | 0, (rng() * SIZE) | 0, 2, 2);
  }
});

const netherBrickT = tex(ctx => {
  fillNoise(ctx, '#3a1a1a', 112, 0.2);
  ctx.fillStyle = shade('#3a1a1a', -0.3);
  for (let y = 0; y < SIZE; y += 4) ctx.fillRect(0, y, SIZE, 1);
  for (let y = 0; y < SIZE; y += 4) { const off = (y / 4) % 2 ? 4 : 0; for (let x = off; x < SIZE; x += 8) ctx.fillRect(x, y, 1, 4); }
});

const netherQuartzT = tex(ctx => {
  fillNoise(ctx, '#6b3a3a', 153, 0.4);
  const rng = mulberry32(153);
  for (let k = 0; k < 6; k++) { ctx.fillStyle = '#e8e0d0'; ctx.fillRect((rng() * SIZE) | 0, (rng() * SIZE) | 0, 2, 2); }
});

/* ---------------- 通用纹理生成 ---------------- */

function paintPowder(spec) {
  return tex(ctx => {
    fillNoise(ctx, spec.base, spec.seed, 0.1);
    const rng = mulberry32(spec.seed + 7);
    for (let k = 0; k < 40; k++) {
      ctx.fillStyle = shade(spec.base, (rng() - 0.5) * 0.4);
      ctx.fillRect((rng() * SIZE) | 0, (rng() * SIZE) | 0, 1, 1);
    }
  });
}

function paintGlazed(spec) {
  return tex(ctx => {
    ctx.fillStyle = spec.base; ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = shade(spec.base, 0.45);
    ctx.beginPath(); ctx.moveTo(8, 2); ctx.lineTo(14, 8); ctx.lineTo(8, 14); ctx.lineTo(2, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(spec.base, -0.25);
    ctx.beginPath(); ctx.moveTo(8, 5); ctx.lineTo(11, 8); ctx.lineTo(8, 11); ctx.lineTo(5, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(spec.base, 0.6);
    ctx.fillRect(7, 7, 2, 2);
  });
}

function paintOre(spec) {
  return tex(ctx => {
    fillNoise(ctx, '#8a9099', spec.seed, 0.4);
    const rng = mulberry32(spec.seed + 3);
    for (let k = 0; k < 6; k++) {
      const x = (rng() * SIZE) | 0, y = (rng() * SIZE) | 0;
      ctx.fillStyle = shade(spec.ore, (rng() - 0.5) * 0.3);
      ctx.fillRect(x, y, 2, 2);
      ctx.fillRect(x + 1, y - 1, 1, 1);
      ctx.fillRect(x - 1, y + 1, 1, 1);
    }
  });
}

function paintSpeckle(spec) {
  return tex(ctx => {
    fillNoise(ctx, spec.base, spec.seed, 0.3);
    const rng = mulberry32(spec.seed + 5);
    for (let k = 0; k < 25; k++) {
      ctx.fillStyle = shade(spec.base, (rng() - 0.5) * 0.5);
      ctx.fillRect((rng() * SIZE) | 0, (rng() * SIZE) | 0, 1, 1);
    }
  });
}

function textureFor(spec) {
  switch (spec.kind) {
    case 'noise':     return tex(ctx => fillNoise(ctx, spec.base, spec.seed, spec.amt ?? 0.4));
    case 'concrete':  return tex(ctx => fillNoise(ctx, spec.base, spec.seed, 0.06));
    case 'powder':    return paintPowder(spec);
    case 'glazed':    return paintGlazed(spec);
    case 'ore':       return paintOre(spec);
    case 'speckle':   return paintSpeckle(spec);
    case 'dirt':      return dirtT;
    case 'stone':     return stoneT;
    case 'cobble':    return cobbleT;
    case 'planks':    return planksT;
    case 'brick':     return brickT;
    case 'glass':     return glassT;
    case 'leaves':    return leavesT;
    case 'sandstone': return sandstoneT;
    case 'water':     return waterT;
    case 'lava':      return lavaT;
    case 'obsidian':  return obsidianT;
    case 'bookshelf': return bookshelfT;
    case 'stonebrick': return stoneBrickT;
    case 'mossycobble': return mossyCobbleT;
    case 'crafting':  return craftingT;
    case 'furnace':   return furnaceT;
    case 'chest':     return chestT;
    case 'bed':       return bedT;
    case 'door':      return doorT;
    case 'doorOpen':  return doorOpenT;
    case 'trapdoor':  return trapdoorT;
    case 'trapdoorOpen': return trapdoorOpenT;
    case 'fence':     return fenceT;
    case 'glowstone': return glowstoneT;
    case 'portal':    return portalT;
    case 'netherbrick': return netherBrickT;
    case 'netherquartz': return netherQuartzT;
    default:          return tex(ctx => fillNoise(ctx, spec.base || '#888', spec.seed || 1, 0.4));
  }
}

function lambert(map, opts = {}) {
  return new THREE.MeshLambertMaterial(Object.assign({ map }, opts));
}

function buildMaterial(b) {
  const kind = b.tex.kind;
  if (kind === 'grass') return [lambert(grassSideT), lambert(grassSideT), lambert(grassTopT), lambert(dirtT), lambert(grassSideT), lambert(grassSideT)];
  if (kind === 'log') return [lambert(logSideT), lambert(logSideT), lambert(logTopT), lambert(logTopT), lambert(logSideT), lambert(logSideT)];
  const map = textureFor(b.tex);
  if (kind === 'lava') return new THREE.MeshLambertMaterial({ map, emissive: new THREE.Color(0x993300), emissiveIntensity: 0.9 });
  if (kind === 'glowstone') return new THREE.MeshLambertMaterial({ map, emissive: new THREE.Color(0x8a6a22), emissiveIntensity: 0.7 });
  const opts = {};
  if (kind === 'glass') { opts.transparent = true; opts.opacity = 0.32; opts.depthWrite = false; }
  if (kind === 'water') { opts.transparent = true; opts.opacity = 0.62; opts.depthWrite = false; }
  if (kind === 'portal') { opts.transparent = true; opts.opacity = 0.7; opts.depthWrite = false; }
  return lambert(map, opts);
}

export const materials = Object.fromEntries(BLOCKS.map(b => [b.id, buildMaterial(b)]));

// 供 HUD 缩略图使用的数据 URL
export function swatchURL(id) {
  const m = materials[id];
  const mat = Array.isArray(m) ? m[2] : m;
  return (mat && mat.map && mat.map.image) ? mat.map.image.toDataURL() : null;
}
