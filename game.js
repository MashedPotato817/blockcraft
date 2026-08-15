// 主模块：渲染、玩家、交互、昼夜、UI、存档与主循环。

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { B, BLOCKS, swatchURL } from './textures.js';
import { item, itemName, block, isSolid } from './registry.js';
import { World, CH, SEA, HEIGHT } from './world.js';
import { ensureAudio, playBreak, playPlace, playBreakFor, playPlaceFor, playStep } from './audio.js';
import { blockSoundCategory } from './soundmap.js';
import { Inventory } from './inventory.js';
import { Survival, fallDamage, MAX_HEALTH, MAX_HUNGER } from './survival.js';
import { mineSeconds, dropItems } from './loot.js';
import { matchRecipe, recipeIngredients, canCraft, craft, RECIPES } from './crafting.js';
import { FurnaceState, smeltResult, fuelTime, SMELT_TIME } from './smelting.js';
import { DropManager } from './drops.js';
import { MobManager } from './mobs.js';
import { AdvancementManager } from './advancements.js';
import { ParticleManager } from './particles.js';
import { WeatherState } from './weather.js';
import { GameModePolicy } from './gamemode.js';
import { applyDamage as damageApply, DAMAGE_SOURCES } from './damage.js';
import { damage as damageTool, isBroken, durabilityRatio, isTool as isToolItem, maxDurability } from './durability.js';
import { boxIntersectsVoxels, moveHorizontal, moveVertical, hasGroundBelow, blockOverlapsPlayer as blockOverlapsPlayerBox, PLAYER_HALF_WIDTH, PLAYER_HEIGHT } from './physics.js';
import { voxelRaycast } from './raycast.js';

const el = s => document.querySelector(s);
const canvas = el('#game');

/* ---------------- 渲染器 / 场景 / 相机 ---------------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x7ec8f0, 40, 130);
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.1, 400);

const player = new THREE.Object3D();
const pitch = new THREE.Object3D();
player.add(pitch);
pitch.add(camera);
scene.add(player);
const EYE = 1.62;
camera.position.set(0, EYE, 0);

/* ---------------- 挖掘裂纹覆盖层 ---------------- */
const crackGeo = new THREE.BoxGeometry(1.002, 1.002, 1.002);
const crackMat = new THREE.MeshBasicMaterial({
  color: 0x000000, transparent: true, opacity: 0, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -1,
});
const crackOverlay = new THREE.Mesh(crackGeo, crackMat);
crackOverlay.visible = false;
scene.add(crackOverlay);

// 更新挖掘裂纹：按进度 0..1 增加不透明度与裂纹感（阶段条纹）
function updateCrackOverlay() {
  if (mining && mining.progress > 0) {
    const ratio = clamp(mining.progress / mining.total, 0, 1);
    crackOverlay.visible = true;
    crackOverlay.position.set(mining.x + 0.5, mining.y + 0.5, mining.z + 0.5);
    crackMat.opacity = 0.15 + ratio * 0.5;
  } else {
    crackOverlay.visible = false;
  }
}

/* ---------------- 光照 / 天空 ---------------- */
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a6b3a, 1.2);
scene.add(hemi);

const sunLight = new THREE.DirectionalLight(0xfff2cc, 2.2);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
const SH = 48;
Object.assign(sunLight.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 150 });
sunLight.shadow.camera.updateProjectionMatrix();
sunLight.shadow.bias = -0.0006;
scene.add(sunLight);
scene.add(sunLight.target);

const sun = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 24), new THREE.MeshBasicMaterial({ color: 0xfff0a0, fog: false }));
const moon = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 24), new THREE.MeshBasicMaterial({ color: 0xe6edff, fog: false }));
scene.add(sun, moon);

const starGeo = new THREE.BufferGeometry();
{
  const n = 900, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(120);
    p[i * 3] = v.x; p[i * 3 + 1] = Math.abs(v.y) * 0.8 + 8; p[i * 3 + 2] = v.z;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
}
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
  color: 0xffffff, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, fog: false,
}));
scene.add(stars);

const cloudGroup = new THREE.Group();
scene.add(cloudGroup);
const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.82 });
for (let i = 0; i < 12; i++) {
  const c = new THREE.Group();
  for (let j = 0; j < 4; j++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 3), cloudMat);
    m.position.set(j * 2.4, Math.sin(j * 1.7) * 0.5, 0);
    c.add(m);
  }
  c.position.set(-80 + Math.random() * 160, 34 + Math.random() * 16, -80 + Math.random() * 160);
  cloudGroup.add(c);
}

/* ---------------- 天气粒子（雨 / 雪） ---------------- */
const WEATHER_PARTICLES = 400;
const rainGeom = new THREE.BufferGeometry();
const rainPos = new Float32Array(WEATHER_PARTICLES * 3);
rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainPoints = new THREE.Points(rainGeom, new THREE.PointsMaterial({
  color: 0xaaccee, size: 0.08, sizeAttenuation: true, transparent: true, opacity: 0, fog: false,
}));
rainPoints.frustumCulled = false;
scene.add(rainPoints);

const snowGeom = new THREE.BufferGeometry();
const snowPos = new Float32Array(WEATHER_PARTICLES * 3);
snowGeom.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowPoints = new THREE.Points(snowGeom, new THREE.PointsMaterial({
  color: 0xffffff, size: 0.14, sizeAttenuation: true, transparent: true, opacity: 0, fog: false,
}));
snowPoints.frustumCulled = false;
scene.add(snowPoints);

// 初始化天气粒子位置（环绕玩家随机散布）
function initWeatherPositions() {
  for (let i = 0; i < WEATHER_PARTICLES; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 60;
    rainPos[i * 3 + 1] = Math.random() * 40;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 60;
    snowPos[i * 3] = (Math.random() - 0.5) * 60;
    snowPos[i * 3 + 1] = Math.random() * 40;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 60;
  }
  rainGeom.attributes.position.needsUpdate = true;
  snowGeom.attributes.position.needsUpdate = true;
}

function updateWeather(dt) {
  weather.update(dt, dimension);
  const raining = weather.isRaining, snowing = weather.isSnowing;
  rainPoints.material.opacity = raining ? 0.55 : 0;
  snowPoints.material.opacity = snowing ? 0.8 : 0;
  if (!raining && !snowing) return;

  const pts = raining ? rainPoints : snowPoints;
  const arr = raining ? rainPos : snowPos;
  const fallSpeed = raining ? 40 : 6;
  const cx = player.position.x, cy = player.position.y, cz = player.position.z;
  for (let i = 0; i < WEATHER_PARTICLES; i++) {
    arr[i * 3 + 1] -= fallSpeed * dt;
    if (arr[i * 3 + 1] < cy - 8) {
      arr[i * 3] = cx + (Math.random() - 0.5) * 60;
      arr[i * 3 + 1] = cy + 20 + Math.random() * 20;
      arr[i * 3 + 2] = cz + (Math.random() - 0.5) * 60;
    }
  }
  pts.geometry.attributes.position.needsUpdate = true;
  pts.position.set(cx, 0, cz);
}

/* ---------------- 世界 ---------------- */
const R = 4; // 视野半径（区块）
let dimension = 'overworld';
const seeds = { overworld: (Math.random() * 0x7fffffff) | 0, nether: (Math.random() * 0x7fffffff) | 0, end: (Math.random() * 0x7fffffff) | 0 };
const editsByDimension = { overworld: new Map(), nether: new Map(), end: new Map() };
let world = new World(scene, seeds.overworld, 'overworld');
let portalCd = 0;

/* ---------------- 玩家状态 ---------------- */
const keys = new Set();
const velocity = new THREE.Vector3();
const move = new THREE.Vector3(); // 当前帧期望的水平移动向量（模块级，供移动辅助函数使用）
let onGround = false, flying = false, locked = false, started = false;
let testMode = false; // E2E 测试模式：无需指针锁定即可驱动模拟（由 __blockcraft.enableTest 开启）
let lastSpace = 0;
const WALK = 5.5, SPRINT = 8.5, SNEAK = 2.5, FLY = 11, JUMP = 8.4, GRAV = 24;
const DAY_LENGTH = 1200; // 一个昼夜周期的秒数（20 分钟，接近原版）
let dayTime = 0.3;
let state = 'start'; // start | playing | palette | paused | inventory | crafting | furnace | chest

/* ---------------- 生存 / 物品 ---------------- */
let gameMode = 'survival'; // 'survival' | 'creative'
const policy = new GameModePolicy(gameMode); // 游戏模式策略唯一来源
const inventory = new Inventory();
const survival = new Survival();
const furnace = new FurnaceState();
let chests = new Map();       // "x,y,z" -> Inventory(27)
let currentChest = null;      // { key, inv }
const achievements = new AdvancementManager();
let dropManager = null;
let mobs = null;
let particles = null;
const weather = new WeatherState();
let mining = null;       // { x, y, z, id, progress, total }
let mouseLeft = false, mouseRight = false;
let airborne = false, peakY = 0;
let isMoving = false, isSprinting = false;
let isNight = false;
let respawnPos = null;
let stepTimer = 0; // 脚步音计时器

/* ---------------- 工具 ---------------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const show = n => n.hidden = false;
const hide = n => n.hidden = true;

function fireAchievement(event) {
  const got = achievements.onEvent(event);
  for (const a of got) toast('达成成就：' + a.title);
  return got;
}

let hurtFlashTimer = null;
function hurtFlash() {
  const f = el('#hurt-flash');
  f.style.transition = 'none';
  f.style.opacity = '0.8';
  requestAnimationFrame(() => {
    f.style.transition = 'opacity 0.5s';
    f.style.opacity = '0';
  });
  clearTimeout(hurtFlashTimer);
  hurtFlashTimer = setTimeout(() => {}, 0);
}

// 统一伤害入口：所有对玩家的伤害必须走这里，由 GameModePolicy 决定是否生效。
// 创造模式免疫所有伤害；生存模式扣除生命并触发红屏。
function applyPlayerDamage(amount, source = DAMAGE_SOURCES.GENERIC) {
  const applied = damageApply(survival, amount, source, policy);
  if (applied) hurtFlash();
  return applied;
}

let toastTimer;
function toast(msg) {
  const t = el('#toast');
  t.textContent = msg;
  t.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.style.opacity = 0, 1400);
}

/* ---------------- 快捷栏 / 方块库 ---------------- */
let selected = 0;
const HOTBAR_COUNT = 9;

function choose(i) {
  const n = gameMode === 'creative' ? BLOCKS.length : HOTBAR_COUNT;
  selected = ((i % n) + n) % n;
  el('#hotbar').querySelectorAll('.slot').forEach((s, idx) => s.classList.toggle('active', idx === selected));
}

function selectedId() {
  if (gameMode === 'creative') return BLOCKS[selected] ? BLOCKS[selected].id : null;
  const s = inventory.slots[selected];
  return s ? s.id : null;
}

function heldTool() {
  if (gameMode === 'creative') return { class: 'pickaxe', tier: 4 };
  const id = selectedId();
  if (id == null) return null;
  const it = item(id);
  return (it && it.tool) ? { class: it.tool, tier: it.tier } : null;
}

// 返回当前手持的工具栈（含耐久字段），仅生存模式且持有工具时非 null
function heldToolStack() {
  if (gameMode === 'creative') return null;
  const stack = inventory.slots[selected];
  if (!stack) return null;
  const it = item(stack.id);
  return (it && it.tool) ? stack : null;
}

// 消耗当前手持工具 1 点耐久；损坏则移除并提示。返回是否损坏。
function consumeHeldDurability() {
  const stack = heldToolStack();
  if (!stack) return false;
  const left = damageTool(stack, 1);
  if (left <= 0) {
    inventory.slots[selected] = null;
    renderHotbar();
    toast(itemName(stack.id) + '已损坏');
    playBreak();
    return true;
  }
  return false;
}

// 构造物品栈；工具附带满耐久
function makeItemStack(id, count = 1) {
  const s = { id, count };
  if (isToolItem(id)) s.dur = maxDurability(id);
  return s;
}

function swatchStyleFor(id) {
  const b = block(id);
  if (b) { const url = swatchURL(id); return `background-color:${b.css};${url ? `background-image:url('${url}')` : ''}`; }
  const it = item(id);
  return `background-color:${it ? it.css : '#888'}`;
}

function updateModeLabel() {
  el('#mode').textContent = gameMode === 'survival' ? '生存' : '创造';
}

// 设置游戏模式并同步 GameModePolicy（唯一权威入口）
function setGameMode(mode) {
  gameMode = mode;
  policy.mode = mode;
  // 切回生存：关闭飞行态，避免残留「生存 + flying=true」的状态
  // （创建→生存、读取旧档、或创造内飞行后切模式都必须复位）
  if (!policy.canFly) {
    if (flying) { flying = false; velocity.set(0, 0, 0); onGround = false; }
  }
  updateModeLabel();
  renderHotbar();
}

function renderHotbar() {
  const bar = el('#hotbar');
  bar.innerHTML = '';
  for (let i = 0; i < HOTBAR_COUNT; i++) {
    const s = document.createElement('button');
    s.className = 'slot' + (i === selected ? ' active' : '');
    if (gameMode === 'creative') {
      const b = BLOCKS[i];
      s.innerHTML = `<small>${i + 1}</small><i class="swatch" style="${swatchStyleFor(b.id)}"></i><label>${b.name}</label>`;
    } else {
      const st = inventory.slots[i];
      if (st) {
        let durBar = '';
        if (st.dur !== undefined) {
          const ratio = durabilityRatio(st);
          const color = ratio > 0.5 ? '#4cd964' : (ratio > 0.25 ? '#ffcc00' : '#ff3b30');
          durBar = `<span class="durbar"><i style="width:${(ratio * 100).toFixed(0)}%;background:${color}"></i></span>`;
        }
        s.innerHTML = `<small>${i + 1}</small><i class="swatch" style="${swatchStyleFor(st.id)}"></i><label>${itemName(st.id)}</label><b class="count">${st.count}</b>${durBar}`;
      } else {
        s.innerHTML = `<small>${i + 1}</small><i class="swatch" style="background-color:transparent"></i><label></label>`;
      }
    }
    s.onclick = () => choose(i);
    bar.append(s);
  }
}

function buildPalette() {
  const g = el('#palette-grid');
  g.innerHTML = '';
  BLOCKS.forEach((b, i) => {
    const s = document.createElement('button');
    s.className = 'pslot';
    s.innerHTML = `<i class="swatch" style="${swatchStyleFor(b.id)}"></i><label>${b.name}</label>`;
    s.onclick = () => { choose(i); closePalette(); };
    g.append(s);
  });
}

/* ---------------- 出生点 ---------------- */
function findSpawn() {
  // 末地：出生在末地岛中心（浮空岛，固定于原点附近）
  if (dimension === 'end') {
    return [0.5, 41, 0.5];
  }
  // 优先森林/平原（有树木），其次任意陆地
  for (let r = 0; r <= 96; r += 4) {
    for (let x = -r; x <= r; x += 4) for (let z = -r; z <= r; z += 4) {
      const h = world.heightAt(x, z);
      if (h < SEA + 2) continue;
      const b = world.terrain.biomeAt(x, z);
      if (b === 'forest' || b === 'plains') return [x + 0.5, h + 1, z + 0.5];
    }
  }
  for (let r = 0; r <= 96; r += 4) {
    for (let x = -r; x <= r; x += 4) for (let z = -r; z <= r; z += 4) {
      const h = world.heightAt(x, z);
      if (h >= SEA + 2) return [x + 0.5, h + 1, z + 0.5];
    }
  }
  return [0.5, SEA + 2, 0.5];
}

function placeAtSpawn() {
  const [x, y, z] = findSpawn();
  respawnPos = [x, y, z];
  player.position.set(x, y, z);
  player.rotation.y = 0;
  pitch.rotation.x = 0;
  velocity.set(0, 0, 0);
  flying = false;
  updateModeLabel();
}

function switchDimension() {
  editsByDimension[dimension] = world.edits;
  // 维度循环：主世界 → 下界 → 末地 → 主世界
  dimension = dimension === 'overworld' ? 'nether' : (dimension === 'nether' ? 'end' : 'overworld');
  world.dispose();
  world = new World(scene, seeds[dimension], dimension);
  world.edits = editsByDimension[dimension];
  resetWorldEntities();
  placeAtSpawn();
  portalCd = 3;
  toast('已传送到' + (dimension === 'nether' ? '下界' : dimension === 'end' ? '末地' : '主世界'));
}

// 重置为全新的主世界（测试/新建世界用）：重置编辑集与实体，回到出生点
function resetWorld() {
  seeds.overworld = seeds.overworld || (Math.random() * 0x7fffffff) | 0;
  editsByDimension.overworld = new Map();
  editsByDimension.nether = new Map();
  editsByDimension.end = new Map();
  dimension = 'overworld';
  world.dispose();
  world = new World(scene, seeds.overworld, 'overworld');
  resetWorldEntities();
  placeAtSpawn();
  portalCd = 0;
  mining = null;
  mouseLeft = mouseRight = false;
  flying = false;
  velocity.set(0, 0, 0);
  // 清空持久化游戏状态，保证测试/新世界从干净状态开始
  inventory.slots = new Array(inventory.slots.length).fill(null);
  survival.health = MAX_HEALTH;
  survival.hunger = MAX_HUNGER;
  survival.exhaustion = 0;
  furnace.input = furnace.fuel = furnace.output = null;
  furnace.burnLeft = 0; furnace.progress = 0;
  chests = new Map();
  currentChest = null;
  achievements.fromJSON([]);
  selected = 0;
  renderHotbar();
}

function checkPortal() {
  if (portalCd > 0) return;
  const px = Math.floor(player.position.x), pz = Math.floor(player.position.z);
  // 传送门 1~2 格高：脚底格与身体格任一命中即触发
  const foot = world.getBlock(px, Math.floor(player.position.y), pz);
  const body = world.getBlock(px, Math.floor(player.position.y + 1), pz);
  if (foot === B.PORTAL || body === B.PORTAL) switchDimension();
}

/* ---------------- 碰撞与移动 ---------------- */
// 玩家碰撞箱尺寸（见 physics.js，唯一事实来源）；这里只维护 world 的方块查询。
function solid(x, y, z) { return isSolid(world.getBlock(x, y, z)); }

// 判断玩家当前碰撞箱（脚底 = player.position）是否与实心方块重叠。
function boxCollides(minX, minY, minZ) {
  return boxIntersectsVoxels(
    { minX, minY, minZ, maxX: minX + PLAYER_HALF_WIDTH * 2, maxY: minY + PLAYER_HEIGHT, maxZ: minZ + PLAYER_HALF_WIDTH * 2 },
    solid
  );
}

// 水平移动（委托 physics.js，逐步推进 + 防穿墙 + 沿墙滑动）
function stepHorizontal(dt) {
  const r = moveHorizontal(
    player.position.x, player.position.z, player.position.y,
    move.x * dt, move.z * dt, solid
  );
  player.position.x = r.x;
  player.position.z = r.z;
}

// 潜行边缘防护（委托 physics.js）
function groundBelow(px, pz) {
  return hasGroundBelow(px, pz, player.position.y, solid);
}

function toggleFly() {
  // 生存模式禁止飞行（由 GameModePolicy 统一决定）
  if (!policy.canFly) { toast('飞行仅在创造模式可用'); return; }
  flying = !flying;
  velocity.set(0, 0, 0);
  onGround = false;
  toast(flying ? '飞行模式已开启' : '飞行模式已关闭');
}

function update(dt) {
  const yaw = player.rotation.y;
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  move.set(0, 0, 0);
  if (keys.has('KeyW')) move.add(forward);
  if (keys.has('KeyS')) move.sub(forward);
  if (keys.has('KeyD')) move.add(right);
  if (keys.has('KeyA')) move.sub(right);

  // 我的世界习惯键位：Ctrl=疾跑，Shift=潜行（飞行时下降），双击空格=切换飞行
  const sneak = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const sprint = keys.has('ControlLeft') || keys.has('ControlRight');
  isMoving = move.lengthSq() > 0;
  isSprinting = sprint && isMoving && !flying;
  let speed = FLY;
  if (!flying) speed = sprint ? SPRINT : (sneak ? SNEAK : WALK);
  if (move.lengthSq() > 0) move.normalize().multiplyScalar(speed);

  // 水平移动（逐步推进 + 潜行边缘防护）
  if (sneak && !flying && onGround && isMoving) {
    // 潜行：先探测目标位置脚下是否有支撑，无支撑则完全锁死水平位移
    const nx = player.position.x + move.x * dt, nz = player.position.z + move.z * dt;
    if (groundBelow(nx, player.position.z) && groundBelow(player.position.x, nz)) {
      stepHorizontal(dt);
    }
  } else {
    stepHorizontal(dt);
  }

  // 垂直移动
  if (flying && policy.canFly) {
    let vy = 0;
    if (keys.has('Space')) vy += FLY;
    if (sneak) vy -= FLY;
    // 统一走 moveVertical，确保天花板/地面碰撞（飞行向上也不穿顶）
    const v = moveVertical(
      player.position.x, player.position.y, player.position.z,
      vy * dt, solid
    );
    player.position.y = v.y;
  } else {
    velocity.y -= GRAV * dt;
    if (keys.has('Space') && onGround) { velocity.y = JUMP; onGround = false; }
    const v = moveVertical(
      player.position.x, player.position.y, player.position.z,
      velocity.y * dt, solid
    );
    if (!v.blocked) {
      if (onGround) { airborne = true; peakY = player.position.y; onGround = false; }
      player.position.y = v.y;
      if (airborne) peakY = Math.max(peakY, v.y);
    } else {
      if (velocity.y < 0) {
        if (airborne) {
          const dmg = fallDamage(peakY - player.position.y);
          if (dmg > 0) applyPlayerDamage(dmg, 'fall');
          airborne = false;
        }
        onGround = true;
      }
      player.position.y = v.y; // 贴合到地面/天花板表面（moveVertical 已算好）
      velocity.y = 0;
    }
  }

  // 脚步音 + 疾跑尘土粒子
  if (!flying && onGround && isMoving) {
    stepTimer -= dt;
    const interval = isSprinting ? 0.22 : 0.42;
    if (stepTimer <= 0) {
      stepTimer = interval;
      // 脚下方块决定脚步材质音
      const belowId = world.getBlock(Math.floor(player.position.x), Math.floor(player.position.y - 1e-7), Math.floor(player.position.z));
      playStep(blockSoundCategory(belowId));
      // 疾跑时在脚下生成尘土粒子
      if (isSprinting) {
        particles.spawn(
          Math.floor(player.position.x), Math.floor(player.position.y) - 1, Math.floor(player.position.z),
          B.DIRT
        );
      }
    }
  } else {
    stepTimer = 0;
  }
}

/* ---------------- 交互 ---------------- */
const raycaster = new THREE.Raycaster();
raycaster.far = 7;
let attackCd = 0;
const INTERACT_REACH = 7; // 交互/瞄准距离（与原 raycaster.far 一致）

// 统一交互目标：先用体素 DDA 查世界数据得到命中方块，再用 THREE 射线查生物，
// 取两者中距离更近者，保证既不隔墙打怪、也不被渲染错位影响。
function raycastTarget() {
  // 相机视线方向（世界空间）
  player.updateMatrixWorld(true);
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const origin = camera.getWorldPosition(new THREE.Vector3());

  // 1) 体素 DDA 射线：直接查世界数据，不依赖渲染网格
  const voxelHit = voxelRaycast(
    (x, y, z) => world.getBlock(x, y, z),
    origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, INTERACT_REACH
  );

  // 2) THREE 射线：查生物（生物有几何体）
  for (const mob of mobs.list) mob.group.updateMatrixWorld(true);
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const mobHit = raycaster.intersectObjects(mobs.list.map(m => m.group), true)[0];
  const mobDist = mobHit ? mobHit.distance : Infinity;

  // 体素命中距离 = voxelHit.t（沿归一化方向）
  const voxelDist = voxelHit ? voxelHit.t : Infinity;

  if (voxelHit && voxelDist <= mobDist) {
    return {
      kind: 'block',
      x: voxelHit.x, y: voxelHit.y, z: voxelHit.z,
      nx: voxelHit.nx, ny: voxelHit.ny, nz: voxelHit.nz,
      id: world.getBlock(voxelHit.x, voxelHit.y, voxelHit.z),
    };
  }
  if (mobHit && mobHit.object.userData.mob) {
    return { kind: 'mob', mob: mobHit.object.userData.mob };
  }
  return null;
}

function blockOverlapsPlayer(bx, by, bz) {
  // 委托 physics.js：目标方块是否与玩家碰撞箱重叠（禁止放置进自己体内）
  return blockOverlapsPlayerBox(bx, by, bz, player.position.x, player.position.y, player.position.z);
}

function breakBlockAt(x, y, z, id) {
  if (id === B.BEDROCK) { toast('基岩无法挖掘'); return; }
  world.setBlock(x, y, z, B.AIR);
  world.rebuildAround(x, z);
  playBreakFor(id);
  particles.spawn(x, y, z, id);
}

function finishMining() {
  const tool = heldTool();
  const loot = dropItems(mining.id, tool ? tool.class : null, tool ? tool.tier : 0);
  world.setBlock(mining.x, mining.y, mining.z, B.AIR);
  world.rebuildAround(mining.x, mining.z);
  playBreakFor(mining.id);
  particles.spawn(mining.x, mining.y, mining.z, mining.id);
  for (const [itemId, count] of loot) dropManager.spawn(mining.x, mining.y, mining.z, itemId, count);
  consumeHeldDurability(); // 正确工具/徒手挖掘都会消耗（徒手 no-op）
}

function placeBlockAt(t) {
  const id = selectedId();
  if (id == null) return;
  if (gameMode === 'survival' && !block(id)) { toast('该物品无法放置'); return; }
  const tx = t.x + t.nx, ty = t.y + t.ny, tz = t.z + t.nz;
  // 目标必须在世界范围内
  if (ty < 0 || ty >= HEIGHT) { toast('超出可放置高度'); return; }
  const cur = world.getBlock(tx, ty, tz);
  // 只能替换空气 / 水 / 熔岩（可替换方块）
  if (cur !== B.AIR && cur !== B.WATER && cur !== B.LAVA) { toast('这里无法放置'); return; }
  if (blockOverlapsPlayer(tx, ty, tz)) { toast('这里不能放置'); return; }
  world.setBlock(tx, ty, tz, id);
  world.rebuildAround(tx, tz);
  playPlaceFor(id);
  if (gameMode === 'survival') { inventory.take(selected, 1); renderHotbar(); } // 只扣选中槽
  toast('放置：' + itemName(id));
}

function attackDamage() {
  const t = heldTool();
  return t ? 3 + t.tier : 2;
}

function damageMobOnce(mob) {
  const killed = mobs.damageMob(mob, attackDamage());
  playBreak();
  consumeHeldDurability(); // 攻击消耗手持工具耐久（徒手 no-op）
  if (killed) {
    fireAchievement({ type: 'kill', hostile: killed.hostile });
    if (killed.drop) {
      dropManager.spawn(killed.x, killed.y + 0.5, killed.z, killed.drop[0], killed.drop[1]);
      toast('掉落：' + itemName(killed.drop[0]));
    }
  } else {
    // 击退：把生物沿玩家→生物方向推离
    const dx = mob.x - player.position.x, dz = mob.z - player.position.z;
    const d = Math.hypot(dx, dz) || 1;
    mob.x += (dx / d) * 0.7;
    mob.z += (dz / d) * 0.7;
    mob.group.position.x = mob.x;
    mob.group.position.z = mob.z;
  }
}

// 每帧更新交互：持有左键 → 指向生物则连续攻击（带冷却），指向方块则连续挖掘。
function updateInteraction(dt) {
  attackCd = Math.max(0, attackCd - dt);
  if (!mouseLeft) { mining = null; return; }
  const t = raycastTarget();
  if (!t) { mining = null; return; }

  if (t.kind === 'mob') {
    mining = null;
    if (attackCd <= 0) { attackCd = 0.35; damageMobOnce(t.mob); }
    return;
  }

  // 指向方块：挖掘
  if (gameMode === 'creative') { breakBlockAt(t.x, t.y, t.z, t.id); mining = null; return; }
  if (t.id === B.BEDROCK) { mining = null; return; }
  if (mining && mining.x === t.x && mining.y === t.y && mining.z === t.z) {
    mining.progress += dt;
    if (mining.progress >= mining.total) { finishMining(); mining = null; }
  } else {
    const tool = heldTool();
    const secs = mineSeconds(t.id, tool ? tool.class : null, tool ? tool.tier : 0);
    if (!isFinite(secs)) { mining = null; return; }
    mining = { x: t.x, y: t.y, z: t.z, id: t.id, progress: 0, total: secs };
  }
}

function eatHeld() {
  if (gameMode !== 'survival') return false;
  const held = selectedId();
  if (held == null) return false;
  const it = item(held);
  if (!it || !it.food) return false;
  survival.eat(it.food, it.food);
  inventory.remove(held, 1);
  renderHotbar();
  playPlace();
  toast('进食：' + itemName(held));
  return true;
}

// Q：丢弃手中 1 个物品（我的世界习惯）
function dropHeldItem() {
  if (gameMode !== 'survival') return;
  const held = selectedId();
  if (held == null) return;
  inventory.remove(held, 1);
  renderHotbar();
  const yaw = player.rotation.y;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  dropManager.spawn(Math.floor(player.position.x + fx), Math.floor(player.position.y + 1), Math.floor(player.position.z + fz), held, 1);
  playPlace();
  toast('丢弃：' + itemName(held));
}

function sleepBed(x, y, z) {
  if (gameMode !== 'survival') return;
  if (!isNight) { toast('只能在夜晚睡觉'); return; }
  dayTime = 0.26; // 日出
  respawnPos = [x + 0.5, y + 1, z + 0.5];
  mobs.clearHostile();
  fireAchievement({ type: 'sleep' });
  toast('已入睡，天亮了');
}

function rightClickBlock(t) {
  if (t.id === B.DOOR) { world.setBlock(t.x, t.y, t.z, B.DOOR_OPEN); world.rebuildAround(t.x, t.z); playPlace(); return; }
  if (t.id === B.DOOR_OPEN) { world.setBlock(t.x, t.y, t.z, B.DOOR); world.rebuildAround(t.x, t.z); playPlace(); return; }
  if (t.id === B.TRAPDOOR) { world.setBlock(t.x, t.y, t.z, B.TRAPDOOR_OPEN); world.rebuildAround(t.x, t.z); playPlace(); return; }
  if (t.id === B.TRAPDOOR_OPEN) { world.setBlock(t.x, t.y, t.z, B.TRAPDOOR); world.rebuildAround(t.x, t.z); playPlace(); return; }
  if (gameMode === 'survival') {
    if (t.id === B.CRAFTING_TABLE) { openCraftingTable(); return; }
    if (t.id === B.FURNACE) { openFurnace(); return; }
    if (t.id === B.CHEST) { openChest(t.x, t.y, t.z); return; }
    if (t.id === B.BED) { sleepBed(t.x, t.y, t.z); return; }
  }
  placeBlockAt(t);
}

function interact(button) {
  if (button === 2) {
    if (eatHeld()) return;
    const t = raycastTarget();
    if (t && t.kind === 'block') rightClickBlock(t);
  }
  // 左键完全交由 updateInteraction 驱动（连续攻击 / 连续挖掘）
}

/* ---------------- 昼夜与天空 ---------------- */
function updateSky(dt) {
  if (dimension === 'nether') {
    isNight = true;
    scene.background = new THREE.Color(0x1a0a0a);
    scene.fog.color.copy(scene.background);
    hemi.intensity = 0.5;
    sunLight.intensity = 0.3;
    sun.visible = false; moon.visible = false;
    stars.material.opacity = 0;
    cloudGroup.visible = false;
    return;
  }
  if (dimension === 'end') {
    // 末地：永恒的昏暗虚空 + 微紫调
    isNight = true;
    scene.background = new THREE.Color(0x120a1a);
    scene.fog.color.copy(scene.background);
    hemi.intensity = 0.45;
    sunLight.intensity = 0.25;
    sun.visible = false; moon.visible = false;
    stars.material.opacity = 0.3;
    stars.material.color.set(0xd8c8ff);
    cloudGroup.visible = false;
    return;
  }
  stars.material.color.set(0xffffff);
  cloudGroup.visible = true;
  const a = (dayTime - 0.25) * Math.PI * 2;
  const sunY = Math.sin(a);
  isNight = sunY < 0;
  const daylight = smoothstep(0, 0.22, sunY);
  const twilight = 1 - Math.min(1, Math.abs(sunY) / 0.2);

  const dayC = new THREE.Color(0x7ec8f0);
  const nightC = new THREE.Color(0x0a1126);
  const duskC = new THREE.Color(0xe8935a);
  const sky = dayC.clone().lerp(nightC, 1 - daylight);
  sky.lerp(duskC, twilight * 0.6);
  // 雨天天空变暗（阴云）
  if (weather.isRaining || weather.isSnowing) sky.lerp(new THREE.Color(0x55606a), 0.5);
  scene.background = sky;
  scene.fog.color.copy(sky);

  const dir = new THREE.Vector3(Math.cos(a), sunY, 0.4).normalize();
  sun.position.copy(player.position).addScaledVector(dir, 130);
  moon.position.copy(player.position).addScaledVector(dir, -130);
  sun.visible = sunY > -0.12;
  moon.visible = sunY < 0.12;

  stars.position.copy(player.position);
  stars.material.opacity = (1 - daylight) * Math.min(1, 0.5 + (1 - daylight));

  hemi.intensity = 0.28 + daylight * 1.0;
  sunLight.intensity = daylight * 2.6;
  sunLight.position.copy(player.position).addScaledVector(dir, 46);
  sunLight.target.position.copy(player.position);

  cloudGroup.position.copy(player.position);
}

/* ---------------- 区块流式加载（逐帧预算，避免卡顿） ---------------- */
function stream() {
  if (!started) return;
  const pcx = Math.floor(player.position.x / CH), pcz = Math.floor(player.position.z / CH);

  // 按与玩家距离排序，逐帧生成少量区块数据
  const need = [];
  for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
    const cx = pcx + dx, cz = pcz + dz;
    if (!world.chunks.has(world.key(cx, cz))) need.push([cx, cz, Math.max(Math.abs(dx), Math.abs(dz))]);
  }
  need.sort((a, b) => a[2] - b[2]);
  let budget = 3;
  for (const [cx, cz] of need) {
    if (budget-- <= 0) break;
    world.ensureChunk(cx, cz);
  }

  // 逐帧为有数据、尚无网格的区块建网格
  const needMesh = [];
  for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
    const cx = pcx + dx, cz = pcz + dz;
    const c = world.chunks.get(world.key(cx, cz));
    if (c && !c.group) needMesh.push([cx, cz, Math.max(Math.abs(dx), Math.abs(dz))]);
  }
  needMesh.sort((a, b) => a[2] - b[2]);
  let mBudget = 1;
  for (const [cx, cz] of needMesh) {
    if (mBudget-- <= 0) break;
    world.meshChunk(cx, cz);
  }

  // 卸载视野外区块（仅清理网格与数据，编辑集仍保留）
  for (const [k, c] of world.chunks) {
    const [cx, cz] = k.split(',').map(Number);
    if (Math.abs(cx - pcx) > R + 2 || Math.abs(cz - pcz) > R + 2) world.unloadChunk(cx, cz);
  }
}

/* ---------------- HUD ---------------- */
let frames = 0, fpsTime = 0, fps = 0;
function renderVitals() {
  const h = Math.ceil(survival.health / 2);
  const hu = Math.ceil(survival.hunger / 2);
  let hs = '', us = '';
  for (let i = 0; i < 10; i++) { hs += i < h ? '❤' : '♡'; us += i < hu ? '🍗' : '♢'; }
  el('#health').textContent = hs;
  el('#hunger').textContent = us;
}

function checkDeath() {
  if (!survival.dead) return;
  toast('你死了！');
  survival.health = MAX_HEALTH;
  survival.hunger = MAX_HUNGER;
  survival.exhaustion = 0;
  const [x, y, z] = respawnPos || findSpawn();
  player.position.set(x, y, z);
  velocity.set(0, 0, 0);
  airborne = false;
}

function updateHUD(dt) {
  frames++; fpsTime += dt;
  if (fpsTime >= 0.5) { fps = Math.round(frames / fpsTime); frames = 0; fpsTime = 0; }
  el('#stats').textContent =
    `X ${player.position.x.toFixed(1)}  Y ${player.position.y.toFixed(1)}  Z ${player.position.z.toFixed(1)} · ${fps} FPS`;
  const total = (dayTime * 24) % 24;
  const h = Math.floor(total), m = Math.floor((total - h) * 60);
  el('#clock').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  renderVitals();
}

/* ---------------- 存档 ---------------- */
const SAVE_KEY = 'blockcraft-save';

function saveGame() {
  editsByDimension[dimension] = world.edits;
  const data = {
    dimension,
    seeds: { overworld: seeds.overworld, nether: seeds.nether, end: seeds.end },
    edits: {
      overworld: [...editsByDimension.overworld],
      nether: [...editsByDimension.nether],
      end: [...editsByDimension.end],
    },
    gameMode,
    player: { x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.rotation.y, pitch: pitch.rotation.x, flying },
    inventory: inventory.toJSON(),
    survival: { health: survival.health, hunger: survival.hunger, exhaustion: survival.exhaustion },
    chests: [...chests].map(([k, inv]) => [k, inv.toJSON()]),
    achievements: achievements.toJSON(),
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return false;
  const data = JSON.parse(raw);
  if (data.dimension) {
    dimension = data.dimension;
    seeds.overworld = data.seeds.overworld;
    seeds.nether = data.seeds.nether;
    seeds.end = data.seeds.end || (Math.random() * 0x7fffffff) | 0;
    editsByDimension.overworld = new Map(data.edits.overworld || []);
    editsByDimension.nether = new Map(data.edits.nether || []);
    editsByDimension.end = new Map(data.edits.end || []);
  } else {
    dimension = 'overworld';
    seeds.overworld = data.seed;
    seeds.nether = (Math.random() * 0x7fffffff) | 0;
    seeds.end = (Math.random() * 0x7fffffff) | 0;
    editsByDimension.overworld = new Map(data.edits || []);
    editsByDimension.nether = new Map();
    editsByDimension.end = new Map();
  }
  world.dispose();
  world = new World(scene, seeds[dimension], dimension);
  world.edits = editsByDimension[dimension];
  resetWorldEntities();
  player.position.set(data.player.x, data.player.y, data.player.z);
  player.rotation.y = data.player.yaw;
  pitch.rotation.x = data.player.pitch;
  flying = data.player.flying;
  velocity.set(0, 0, 0);
  setGameMode(data.gameMode || 'survival');
  inventory.slots = Inventory.fromJSON(data.inventory).slots;
  survival.health = (data.survival && data.survival.health != null) ? data.survival.health : MAX_HEALTH;
  survival.hunger = (data.survival && data.survival.hunger != null) ? data.survival.hunger : MAX_HUNGER;
  survival.exhaustion = (data.survival && data.survival.exhaustion != null) ? data.survival.exhaustion : 0;
  chests = new Map((data.chests || []).map(([k, a]) => [k, Inventory.fromJSON(a)]));
  achievements.fromJSON(data.achievements);
  updateModeLabel();
  renderHotbar();
  return true;
}

/* ---------------- UI 事件 ---------------- */
function closePalette() { hide(el('#palette')); state = 'playing'; canvas.requestPointerLock(); }

let cursorStack = null; // 物品栏界面中「手上拿着」的栈

function openInventory() {
  clearCraft();
  setCraftSize(2);
  renderInventory();
  renderCraft();
  renderCursor();
  state = 'inventory';
  document.exitPointerLock();
}

function closeInventory() {
  clearCraft();
  hide(el('#inventory'));
  if (cursorStack) { inventory.addStack(cursorStack); cursorStack = null; }
  state = 'playing';
  canvas.requestPointerLock();
}

function renderInventoryInto(sel) {
  const g = el(sel);
  g.innerHTML = '';
  for (let i = 0; i < inventory.slots.length; i++) {
    const s = document.createElement('button');
    s.className = 'islot' + (i === selected ? ' active' : '');
    const st = inventory.slots[i];
    let durBar = '';
    if (st && st.dur !== undefined) {
      const ratio = durabilityRatio(st);
      const color = ratio > 0.5 ? '#4cd964' : (ratio > 0.25 ? '#ffcc00' : '#ff3b30');
      durBar = `<span class="durbar"><i style="width:${(ratio * 100).toFixed(0)}%;background:${color}"></i></span>`;
    }
    s.innerHTML = st ? `<i class="swatch" style="${swatchStyleFor(st.id)}"></i><b class="count">${st.count}</b>${durBar}` : '';
    s.onclick = () => invClick(i);
    g.append(s);
  }
}

function renderInventory() { renderInventoryInto('#inv-grid'); }

function invClick(i) {
  const st = inventory.slots[i];
  if (cursorStack) {
    const left = inventory.putStack(i, cursorStack);
    cursorStack = left > 0 ? { id: cursorStack.id, count: left, dur: cursorStack.dur } : null;
  } else if (st) {
    cursorStack = inventory.take(i);
  }
  renderInventory();
  renderHotbar();
  renderCursor();
}

function renderCursor() {
  const c = el('#inv-cursor');
  if (cursorStack) {
    c.innerHTML = `<i class="swatch" style="${swatchStyleFor(cursorStack.id)}"></i><b class="count">${cursorStack.count}</b>`;
    c.style.display = 'flex';
  } else {
    c.innerHTML = '';
    c.style.display = 'none';
  }
}

/* ---- 合成 ---- */
let craftSize = 2;
let craftGrid = new Array(4).fill(0); // 每格 0 或物品 id

function clearCraft() {
  for (let i = 0; i < craftGrid.length; i++) {
    if (craftGrid[i]) { inventory.add(craftGrid[i], 1); craftGrid[i] = 0; }
  }
}

function setCraftSize(n) {
  craftSize = n;
  craftGrid = new Array(n * n).fill(0);
}

function craftResult() {
  const r = matchRecipe(craftGrid.map(id => id || 0), craftSize, craftSize);
  return r ? r.result : null;
}

function activeCraftEls() {
  if (craftSize === 3) return [el('#craft-table-grid'), el('#craft-table-output')];
  return [el('#craft-grid'), el('#craft-output')];
}

function renderCraft() {
  const [gridEl, outEl] = activeCraftEls();
  gridEl.innerHTML = '';
  for (let i = 0; i < craftGrid.length; i++) {
    const s = document.createElement('button');
    s.className = 'craft-slot';
    const id = craftGrid[i];
    s.innerHTML = id ? `<i class="swatch" style="${swatchStyleFor(id)}"></i>` : '';
    s.onclick = () => craftSlotClick(i);
    gridEl.append(s);
  }
  const r = craftResult();
  outEl.innerHTML = r ? `<i class="swatch" style="${swatchStyleFor(r[0])}"></i><b class="count">${r[1]}</b>` : '';
  outEl.onclick = craftOutputClick;
}

function craftSlotClick(i) {
  const id = craftGrid[i];
  if (cursorStack && !id) {
    craftGrid[i] = cursorStack.id;
    cursorStack.count -= 1;
    if (cursorStack.count <= 0) cursorStack = null;
  } else if (!cursorStack && id) {
    cursorStack = { id, count: 1 };
    craftGrid[i] = 0;
  }
  renderCraft();
  renderCursor();
}

function craftOutputClick() {
  const r = craftResult();
  if (!r) return;
  for (let i = 0; i < craftGrid.length; i++) craftGrid[i] = 0;
  const [id, count] = r;
  const itemStack = makeItemStack(id, count);
  if (cursorStack && cursorStack.id === id && !isToolItem(id)) cursorStack.count += count;
  else if (!cursorStack) cursorStack = itemStack;
  else inventory.addStack(itemStack);
  fireAchievement({ type: 'craft', item: id });
  renderCraft();
  renderInventory();
  renderHotbar();
  renderCursor();
}

function openCraftingTable() {
  clearCraft();
  setCraftSize(3);
  renderCraft();
  state = 'crafting';
  document.exitPointerLock();
}

function closeCraftingTable() {
  clearCraft();
  hide(el('#crafting'));
  state = 'playing';
  canvas.requestPointerLock();
}

/* ---- 配方书 ---- */
function renderRecipeBook() {
  const list = el('#recipe-list');
  list.innerHTML = '';
  for (const r of RECIPES) {
    const craftable = canCraft(r, inventory);
    const ing = recipeIngredients(r).map(([id, c]) => itemName(id) + '×' + c).join(' ');
    const b = document.createElement('button');
    b.className = 'recipe' + (craftable ? '' : ' disabled');
    b.innerHTML = `<i class="swatch" style="${swatchStyleFor(r.result[0])}"></i><span class="rname">${itemName(r.result[0])}×${r.result[1]}</span><span class="ing">${ing}</span>`;
    b.onclick = () => recipeClick(r);
    list.append(b);
  }
}

function recipeClick(r) {
  const out = craft(r, inventory);
  if (!out) { toast('材料不足'); return; }
  const itemStack = makeItemStack(out[0], out[1]);
  if (cursorStack && cursorStack.id === out[0] && !isToolItem(out[0])) cursorStack.count += out[1];
  else if (!cursorStack) cursorStack = itemStack;
  else inventory.addStack(itemStack);
  fireAchievement({ type: 'craft', item: out[0] });
  renderRecipeBook();
  renderInventory();
  renderHotbar();
  renderCursor();
}

/* ---- 熔炉 ---- */
function openFurnace() {
  renderFurnace();
  state = 'furnace';
  document.exitPointerLock();
}

function closeFurnace() {
  hide(el('#furnace'));
  state = 'playing';
  canvas.requestPointerLock();
}

/* ---- 箱子 ---- */
function getChest(x, y, z) {
  const key = `${x},${y},${z}`;
  if (!chests.has(key)) chests.set(key, new Inventory(27));
  return chests.get(key);
}

function openChest(x, y, z) {
  currentChest = { key: `${x},${y},${z}`, inv: getChest(x, y, z) };
  renderChest();
  renderInventoryInto('#chest-inv-grid');
  renderCursor();
  state = 'chest';
  document.exitPointerLock();
}

function closeChest() {
  hide(el('#chest'));
  if (cursorStack) { inventory.addStack(cursorStack); cursorStack = null; }
  currentChest = null;
  state = 'playing';
  canvas.requestPointerLock();
}

function renderChest() {
  const g = el('#chest-grid');
  g.innerHTML = '';
  const inv = currentChest.inv;
  for (let i = 0; i < inv.slots.length; i++) {
    const s = document.createElement('button');
    s.className = 'islot';
    const st = inv.slots[i];
    s.innerHTML = st ? `<i class="swatch" style="${swatchStyleFor(st.id)}"></i><b class="count">${st.count}</b>` : '';
    s.onclick = () => chestSlotClick(i);
    g.append(s);
  }
}

function chestSlotClick(i) {
  const inv = currentChest.inv;
  const st = inv.slots[i];
  if (cursorStack) {
    const left = inv.putStack(i, cursorStack);
    cursorStack = left > 0 ? { id: cursorStack.id, count: left, dur: cursorStack.dur } : null;
  } else if (st) {
    cursorStack = inv.take(i);
  }
  renderChest();
  renderInventoryInto('#chest-inv-grid');
  renderHotbar();
  renderCursor();
}

function renderFurnaceSlot(sel, stack, which) {
  const slot = el(sel);
  slot.innerHTML = stack ? `<i class="swatch" style="${swatchStyleFor(stack.id)}"></i><b class="count">${stack.count}</b>` : '';
  slot.onclick = () => furnaceSlotClick(which);
}

function renderFurnace() {
  renderFurnaceSlot('#furnace-input', furnace.input, 'input');
  renderFurnaceSlot('#furnace-fuel', furnace.fuel, 'fuel');
  renderFurnaceSlot('#furnace-output', furnace.output, 'output');
  const ratio = furnace.burnLeft > 0 ? Math.min(1, furnace.progress / SMELT_TIME) : 0;
  el('#furnace-progress-fill').style.width = (ratio * 100) + '%';
  el('#furnace-progress').classList.toggle('lit', furnace.burnLeft > 0);
}

function furnaceSlotClick(which) {
  if (which === 'output') {
    const o = furnace.output;
    if (!o) return;
    if (!cursorStack) { cursorStack = o; furnace.output = null; }
    else if (cursorStack.id === o.id) { cursorStack.count += o.count; furnace.output = null; }
    else return;
  } else {
    const cur = furnace[which];
    if (cursorStack) {
      if (which === 'input' && smeltResult(cursorStack.id) == null) { toast('该物品无法熔炼'); return; }
      if (which === 'fuel' && fuelTime(cursorStack.id) <= 0) { toast('该物品不能作为燃料'); return; }
      if (cur && cur.id === cursorStack.id) { cur.count += cursorStack.count; cursorStack = null; }
      else if (!cur) { furnace[which] = { id: cursorStack.id, count: cursorStack.count }; cursorStack = null; }
      else return;
    } else if (cur) {
      cursorStack = cur;
      furnace[which] = null;
    }
  }
  renderFurnace();
  renderCursor();
}

function bindUI() {
  el('#enter').onclick = () => {
    ensureAudio();
    hide(el('#start'));
    started = true;
    placeAtSpawn();
    // 先同步生成出生点周边 3×3 区块，防止玩家坠落；其余在帧循环里逐帧补齐。
    const pcx = Math.floor(player.position.x / CH), pcz = Math.floor(player.position.z / CH);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) world.meshChunk(pcx + dx, pcz + dz);
    state = 'playing';
    canvas.requestPointerLock();
  };

  el('#palette-close').onclick = closePalette;
  el('#inv-close').onclick = closeInventory;
  el('#craft-close').onclick = closeCraftingTable;
  el('#recipe-toggle').onclick = () => {
    const rb = el('#recipe-book');
    rb.hidden = !rb.hidden;
    if (!rb.hidden) renderRecipeBook();
  };
  el('#furnace-close').onclick = closeFurnace;
  el('#chest-close').onclick = closeChest;
  el('#resume').onclick = () => { hide(el('#pause')); canvas.requestPointerLock(); };
  el('#save').onclick = () => { saveGame(); el('#pause-hint').textContent = '已保存到本地'; };
  el('#load').onclick = () => {
    if (loadGame()) el('#pause-hint').textContent = '已读取存档';
    else el('#pause-hint').textContent = '本地暂无存档';
  };
  el('#new').onclick = () => {
    seeds.overworld = (Math.random() * 0x7fffffff) | 0;
    seeds.nether = (Math.random() * 0x7fffffff) | 0;
    seeds.end = (Math.random() * 0x7fffffff) | 0;
    editsByDimension.overworld = new Map();
    editsByDimension.nether = new Map();
    editsByDimension.end = new Map();
    dimension = 'overworld';
    world.dispose();
    world = new World(scene, seeds.overworld, 'overworld');
    resetWorldEntities();
    placeAtSpawn();
    el('#pause-hint').textContent = '已创建新世界（种子 ' + seeds.overworld + '）';
  };
  el('#toggle-mode').onclick = () => {
    setGameMode(gameMode === 'survival' ? 'creative' : 'survival');
    selected = 0;
    el('#pause-hint').textContent = '已切换到' + (gameMode === 'survival' ? '生存' : '创造') + '模式';
  };
}

/* ---------------- 输入 ---------------- */

// 统一释放所有输入状态：鼠标按下、键盘按键、进行中的挖掘。
// 指针锁丢失 / 失焦 / 隐藏 / 暂停 / 打开 UI 时调用，杜绝「持续挖掘 / 持续移动 / 交互失灵」残留。
function releaseAllInputs() {
  mouseLeft = false;
  mouseRight = false;
  keys.clear();
  mining = null;
  updateCrackOverlay();
}

function bindInput() {
  addEventListener('keydown', e => {
    if (e.code === 'Escape') {
      if (state === 'inventory') closeInventory();
      if (state === 'crafting') closeCraftingTable();
      if (state === 'furnace') closeFurnace();
      if (state === 'chest') closeChest();
      return; // 其余交给浏览器退出指针锁定
    }
    keys.add(e.code);
    if (!locked) return;
    if (e.code.startsWith('Digit')) {
      const n = +e.code.slice(5);
      if (n >= 1 && n <= HOTBAR_COUNT) choose(n - 1);
    }
    if (e.code === 'KeyE') {
      if (gameMode === 'survival') { openInventory(); }
      else { state = 'palette'; document.exitPointerLock(); }
    }
    if (e.code === 'KeyF') toggleFly();
    if (e.code === 'KeyQ') dropHeldItem();
    if (e.code === 'Space') {
      const t = performance.now();
      if (t - lastSpace < 260) toggleFly();
      lastSpace = t;
    }
  });
  addEventListener('keyup', e => keys.delete(e.code));

  addEventListener('mousemove', e => {
    if (!locked) return;
    player.rotation.y -= e.movementX * 0.0024;
    pitch.rotation.x = clamp(pitch.rotation.x - e.movementY * 0.0024, -1.55, 1.55);
  });
  addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('mousedown', e => {
    if (!locked) return;
    ensureAudio();
    if (e.button === 0) { mouseLeft = true; }
    else if (e.button === 2) { mouseRight = true; interact(2); }
  });
  canvas.addEventListener('mouseup', e => {
    if (e.button === 0) mouseLeft = false;
    if (e.button === 2) mouseRight = false;
  });

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    // 指针锁异常退出（Esc / Alt-Tab / 失焦）会残留鼠标键盘状态，必须清空
    if (!locked) releaseAllInputs();
    hide(el('#start')); hide(el('#hud')); hide(el('#palette')); hide(el('#pause')); hide(el('#loading')); hide(el('#inventory')); hide(el('#crafting')); hide(el('#furnace')); hide(el('#chest'));
    if (locked) { state = 'playing'; show(el('#hud')); }
    else if (state === 'palette') { show(el('#palette')); }
    else if (state === 'inventory') { show(el('#inventory')); }
    else if (state === 'crafting') { show(el('#crafting')); }
    else if (state === 'furnace') { show(el('#furnace')); }
    else if (state === 'chest') { show(el('#chest')); }
    else if (state === 'paused') { show(el('#pause')); }
    else if (state === 'playing') { state = 'paused'; show(el('#pause')); }
  });

  // 窗口失焦 / 页面隐藏：清空输入，避免回到页面时残留持续移动/挖掘
  addEventListener('blur', () => releaseAllInputs());
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAllInputs(); });
}

/* ---------------- 主循环 ---------------- */
// 固定 60Hz 模拟步长 + 累加器：模拟用恒定 dt，渲染用可变帧率。
const FIXED_DT = 1 / 60;
let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  // 累加真实流逝时间，最多补 0.25s，避免螺旋死亡
  let frameTime = (now - last) / 1000;
  last = now;
  if (frameTime > 0.25) frameTime = 0.25;
  accumulator += frameTime;

  // 固定步长模拟（可能一帧内跑多步）
  while (accumulator >= FIXED_DT) {
    const dt = FIXED_DT;
    accumulator -= FIXED_DT;

    stream();
    if (locked || testMode) {
      update(dt);
      if (gameMode === 'survival') survival.update(dt, isMoving, isSprinting);
      updateInteraction(dt);
      updateCrackOverlay();
      dropManager.update(dt, player.position, (id, count) => {
        const left = inventory.add(id, count);
        if (left !== count) { renderHotbar(); fireAchievement({ type: 'pickup', item: id }); }
        return left;
      });
      mobs.update(dt, player.position, { night: isNight, dimension, playerDead: survival.dead, onHitPlayer: d => { applyPlayerDamage(d, DAMAGE_SOURCES.MOB); } });
      checkDeath();
      checkPortal();
    }
    portalCd = Math.max(0, portalCd - dt);
    if (started && furnace.update(dt) && furnace.output) fireAchievement({ type: 'smelt', item: furnace.output.id });
    if (state === 'furnace') renderFurnace();
    particles.update(dt);

    dayTime = (dayTime + dt / DAY_LENGTH) % 1;
    updateSky(dt);
    updateWeather(dt);
  }

  if (locked || testMode) updateHUD(FIXED_DT);
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ---------------- 世界实体（掉落物 / 生物） ---------------- */
function resetWorldEntities() {
  dropManager.dispose();
  dropManager = new DropManager(scene, world);
  mobs.clear();
  mobs = new MobManager(scene, world);
  particles.clear();
}

/* ---------------- 启动 ---------------- */
dropManager = new DropManager(scene, world);
mobs = new MobManager(scene, world);
particles = new ParticleManager(scene);
initWeatherPositions();
updateModeLabel();
renderHotbar();
buildPalette();
bindUI();
bindInput();
show(el('#start'));
window.__blockcraft = {
  mobCount: () => mobs.list.length,
  mobs: () => mobs.list.map(m => m.type),
  mobInfo: () => mobs.list.map(m => ({ type: m.type, hw: m.hw, h: m.h })),
  hostile: () => mobs.list.filter(m => m.hostile).length,
  positions: () => mobs.list.map(m => [Math.round(m.x), Math.round(m.y), Math.round(m.z)]),
  setDayTime: t => { dayTime = t; },
  give: (id, count) => { inventory.add(id, count); renderHotbar(); },
  count: id => inventory.count(id),
  openChest: (x, y, z) => openChest(x, y, z),
  chestCount: () => chests.size,
  sleep: (x, y, z) => sleepBed(x, y, z),
  achievementKeys: () => [...achievements.granted],
  particleCount: () => particles.particles.length,
  spawnParticle: (x, y, z, id) => particles.spawn(x, y, z, id),
  dimension: () => dimension,
  switchDim: () => switchDimension(),
  spawnMob: (type, x, y, z) => mobs.spawn(type, x, y, z),
  mobHealths: () => mobs.list.map(m => [m.type, m.health]),
  aimAt: (tx, ty, tz) => {
    const dx = tx - player.position.x, dz = tz - player.position.z;
    const dy = ty - (player.position.y + EYE);
    player.rotation.y = Math.atan2(-dx, -dz);
    pitch.rotation.x = Math.atan2(dy, Math.hypot(dx, dz));
  },
  setMouseLeft: v => { mouseLeft = v; },
  raycast: () => { const t = raycastTarget(); return t ? { kind: t.kind, id: t.id } : null; },
  teleport: (x, y, z) => { player.position.set(x, y, z); velocity.set(0,0,0); },
  setBlock: (x, y, z, id) => { world.setBlock(x, y, z, id); world.rebuildAround(x, z); },
  getBlock: (x, y, z) => world.getBlock(x, y, z),
  setSelected: i => { selected = i; renderHotbar(); },
  meshCount: () => world.visibleMeshes().length,
  heightAt: (x, z) => world.heightAt(x, z),
  miningState: () => mining ? { x: mining.x, y: mining.y, z: mining.z, progress: Math.round(mining.progress*100)/100, total: mining.total } : null,
  mouseLeftState: () => mouseLeft,
  heldToolState: () => { const t = heldTool(); return t; },
  heldDurability: () => { const s = heldToolStack(); return s ? s.dur : null; },
  weatherState: () => weather.state,
  setWeather: (s) => { weather.set(s); },
  stepInteraction: () => { updateInteraction(0.016); return mining ? { x: mining.x, y: mining.y, z: mining.z, id: mining.id, progress: mining.progress, total: mining.total } : null; },

  // ---- E2E 测试引导：无需指针锁定即可进入游玩态并驱动模拟 ----
  enableTest(opts = {}) {
    testMode = true;
    started = true;
    hide(el('#start'));
    show(el('#hud'));
    if (opts.reset !== false) resetWorld(); // 默认重置为全新主世界，确保测试隔离
    setGameMode(opts.creative ? 'creative' : 'survival');
    if (!opts.skipSpawn) {
      placeAtSpawn();
      // 同步生成出生点周边 3×3 区块，保证 getBlock 立即可用（对齐真实 #enter 流程）
      const pcx = Math.floor(player.position.x / CH), pcz = Math.floor(player.position.z / CH);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) world.meshChunk(pcx + dx, pcz + dz);
    }
    state = 'playing';
    return { ok: true, mode: gameMode, pos: [player.position.x, player.position.y, player.position.z] };
  },
  resetWorld: () => { resetWorld(); return { dim: dimension }; },
  playerPos: () => [player.position.x, player.position.y, player.position.z],
  onGround: () => onGround,
  health: () => survival.health,
  flyingState: () => flying,
  slotCount: (i) => { const s = inventory.slots[i]; return s ? s.count : 0; },
  selectedSlot: () => selected,
  setKey: (code, down) => { if (down) keys.add(code); else keys.delete(code); },
  mode: () => gameMode,
  setGameMode: (m) => { setGameMode(m); return gameMode; },
  // 直接设定飞行标志（模拟创造开启飞行后的状态），用于验证切回生存时被清除
  setFlying: (v) => { flying = !!v; return flying; },
  keysState: () => [...keys],
  // 手动触发统一输入释放，验证历史残留下发前提
  releaseAll: () => releaseAllInputs(),
  spawnDrop: (x, y, z, id, count) => dropManager.spawn(x, y, z, id, count),
  dropCount: () => dropManager.drops.length,
  stepFrame: (n = 1) => { for (let i = 0; i < n; i++) { stream(); update(0.016); updateInteraction(0.016); dropManager.update(0.016, player.position, (id, c) => inventory.add(id, c)); mobs.update(0.016, player.position, { night: isNight, dimension, playerDead: survival.dead, onHitPlayer: d => applyPlayerDamage(d, 'mob') }); checkPortal(); } },
};
requestAnimationFrame(frame);
