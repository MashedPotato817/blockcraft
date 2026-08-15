// 生物：方块模型 + AI（漫游 / 追逐）+ 草地/夜晚生成 + 生命值与掉落。

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { B, ITEM, isSolid } from './registry.js';
import { boxIntersectsVoxels, playerBox } from './physics.js';
import { voxelRaycast } from './raycast.js';
import { mobTexture, mobSpecies, WHITE, remapBoxUVs } from './mob-textures.js';

// 碰撞箱尺寸（原版近似值）。hw=半宽，h=身高，作为模型/AI/射线检测的共同数据源。
// 此前所有生物固定 0.7×1.8，导致鸡/蜘蛛/牛/恶魂/末影人的碰撞与模型严重不符。
const MOB_TYPES = {
  pig:     { name: '猪',     scale: 1.0,  hw: 0.45, h: 0.9,  hostile: false, health: 10, drop: [ITEM.PORKCHOP, 1], shape: 'quadruped' },
  cow:     { name: '牛',     scale: 1.1,  hw: 0.45, h: 1.4,  hostile: false, health: 10, drop: [ITEM.BEEF, 1], shape: 'quadruped' },
  sheep:   { name: '羊',     scale: 1.0,  hw: 0.45, h: 1.3,  hostile: false, health: 10, drop: [ITEM.MUTTON, 1], shape: 'quadruped' },
  chicken: { name: '鸡',     scale: 0.55, hw: 0.2,  h: 0.7,  hostile: false, health: 4,  drop: [ITEM.CHICKEN, 1], shape: 'chicken' },
  zombie:  { name: '僵尸',   scale: 1.0,  hw: 0.3,  h: 1.95, hostile: true,  health: 20, damage: 3,  drop: [ITEM.ROTTEN_FLESH, 1], shape: 'humanoid' },
  skeleton:{ name: '骷髅',   scale: 1.0,  hw: 0.3,  h: 1.95, hostile: true,  health: 20, damage: 2,  drop: [ITEM.BONE, 1], shape: 'humanoid' },
  creeper: { name: '苦力怕', scale: 1.0,  hw: 0.3,  h: 1.7,  hostile: true,  health: 20, damage: 12, drop: [ITEM.GUNPOWDER, 1], shape: 'creeper' },
  spider:  { name: '蜘蛛',   scale: 0.6,  hw: 0.7,  h: 0.9,  hostile: true,  health: 16, damage: 2,  drop: [ITEM.STRING, 1], shape: 'spider' },
  // 下界专属
  zombie_pigman: { name: '僵尸猪人', scale: 1.0, hw: 0.3, h: 1.95, hostile: false, neutral: true, health: 20, damage: 5, drop: [ITEM.ROTTEN_FLESH, 1], nether: true, shape: 'humanoid' },
  ghast:         { name: '恶魂',     scale: 2.0, hw: 2.0, h: 4.0,  hostile: true,  health: 10, damage: 4, drop: [ITEM.GUNPOWDER, 1], nether: true, flying: true, shape: 'ghast' },
  enderman:      { name: '末影人',   scale: 1.25, hw: 0.3, h: 2.9, hostile: false, neutral: true, health: 40, damage: 7, drop: [ITEM.ROTTEN_FLESH, 1], end: true, shape: 'humanoid' },
};

// 几何缓存：按尺寸复用 BoxGeometry，避免每个生物实例重复 new（性能友好）
const geomCache = new Map();
function boxGeom(w, h, d) {
  const key = `${w.toFixed(2)}x${h.toFixed(2)}x${d.toFixed(2)}`;
  let g = geomCache.get(key);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geomCache.set(key, g); }
  return g;
}

// 头部专用几何：标准 box 的 UV 被重映射到 3×2 图集，面部只出现在正面。
// 图集版式对所有物种一致，故可跨物种缓存几何。
const headGeomCache = new Map();
function headGeom(w, h, d) {
  const key = `${w.toFixed(2)}x${h.toFixed(2)}x${d.toFixed(2)}`;
  let g = headGeomCache.get(key);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); remapBoxUVs(g); headGeomCache.set(key, g); }
  return g;
}

// 部位材质缓存。单一着色源：带贴图的部位用 white base（不再二次乘色压暗）；
// 纯色部位（腿/臂）直接用物种腿色作为 material.color。
const matCache = new Map();
function partMat(kind, part) {
  const key = kind + '|' + part;
  let m = matCache.get(key);
  if (!m) {
    const spec = mobSpecies(kind);
    if (part === 'leg' || part === 'arm') {
      m = new THREE.MeshLambertMaterial({ color: new THREE.Color(spec.leg) });
    } else if (part === 'body') {
      const tex = mobTexture(kind, 'body');
      m = tex
        ? new THREE.MeshLambertMaterial({ map: tex, color: WHITE })
        : new THREE.MeshLambertMaterial({ color: new THREE.Color(spec.base) });
    } else {
      // head：图集材质，面部在正面
      m = new THREE.MeshLambertMaterial({ map: mobTexture(kind, 'head'), color: WHITE });
    }
    matCache.set(key, m);
  }
  return m;
}

// 构建生物部件网格。part: 'head' | 'body' | 'leg' | 'arm'
function box(w, h, d, kind, part) {
  const geo = part === 'head' ? headGeom(w, h, d) : boxGeom(w, h, d);
  return new THREE.Mesh(geo, partMat(kind, part));
}

// 恶魂火球：共享几何与材质，只实例化少量网格
const FIREBALL_GEO = new THREE.SphereGeometry(0.3, 8, 8);
const FIREBALL_MAT = new THREE.MeshBasicMaterial({ color: 0xff8030, transparent: true, opacity: 0.95 });

// 火球速率（格/秒）与存在时长上限
const FIREBALL_SPEED = 14;
const FIREBALL_LIFE = 3.5;

// 物种模板缓存：每个物种一个 Group 模板，spawn 时 clone()，共享几何与材质
const modelCache = new Map();
function getModel(type) {
  let g = modelCache.get(type);
  if (!g) { g = buildModel(type); modelCache.set(type, g); }
  return g.clone(true);
}

function buildModel(type) {
  const t = MOB_TYPES[type];
  const s = t.scale;
  const g = new THREE.Group();
  const shape = t.shape || 'quadruped';
  const bx = (w, h, d, part) => box(w, h, d, type, part);

  if (shape === 'ghast') {
    // 恶魂：单个大立方体 + 若干触须（下方小方块）
    const body = bx(1.6 * s, 1.6 * s, 1.6 * s, 'body');
    body.position.y = 1.0 * s;
    g.add(body);
    for (let k = 0; k < 5; k++) {
      const tentacle = bx(0.25 * s, 0.6 * s, 0.25 * s, 'leg');
      tentacle.position.set((k - 2) * 0.5 * s, 0.2 * s, 0);
      g.add(tentacle);
    }
  } else if (shape === 'spider') {
    // 蜘蛛：扁平躯干 + 8 条腿 + 低矮头
    const body = bx(1.2 * s, 0.5 * s, 0.9 * s, 'body');
    body.position.y = 0.6 * s;
    g.add(body);
    const head = bx(0.5 * s, 0.4 * s, 0.5 * s, 'head');
    head.position.set(0, 0.65 * s, 0.55 * s);
    g.add(head);
    for (let k = 0; k < 8; k++) {
      const ang = (Math.PI * 2 * k) / 8;
      const leg = bx(0.1 * s, 0.7 * s, 0.1 * s, 'leg');
      leg.position.set(Math.cos(ang) * 0.55 * s, 0.35 * s, Math.sin(ang) * 0.5 * s);
      leg.rotation.z = Math.cos(ang) * 0.4;
      leg.rotation.x = Math.sin(ang) * 0.4;
      g.add(leg);
    }
  } else if (shape === 'chicken') {
    // 鸡：圆身 + 小头 + 喙 + 2 细腿
    const body = bx(0.5 * s, 0.6 * s, 0.7 * s, 'body');
    body.position.y = 0.55 * s;
    g.add(body);
    const head = bx(0.35 * s, 0.35 * s, 0.35 * s, 'head');
    head.position.set(0, 1.0 * s, 0.3 * s);
    g.add(head);
    const beak = bx(0.15 * s, 0.12 * s, 0.2 * s, 'leg');
    beak.position.set(0, 0.98 * s, 0.5 * s);
    g.add(beak);
    for (const [dx, dz] of [[0.15, 0], [-0.15, 0]]) {
      const leg = bx(0.08 * s, 0.4 * s, 0.08 * s, 'leg');
      leg.position.set(dx * s, 0.2 * s, dz * s);
      g.add(leg);
    }
  } else if (shape === 'creeper') {
    // 苦力怕：瘦高躯干 + 高头（近似无腿，头贴地）
    const body = bx(0.5 * s, 0.7 * s, 0.5 * s, 'body');
    body.position.y = 0.95 * s;
    g.add(body);
    const head = bx(0.6 * s, 0.6 * s, 0.6 * s, 'head');
    head.position.set(0, 1.65 * s, 0);
    g.add(head);
    for (const [dx, dz] of [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) {
      const leg = bx(0.2 * s, 0.5 * s, 0.2 * s, 'leg');
      leg.position.set(dx * s, 0.25 * s, dz * s);
      g.add(leg);
    }
  } else if (shape === 'humanoid') {
    // 人形（僵尸/骷髅/猪人/末影人）：躯干 + 头 + 2 腿 + 2 臂
    const body = bx(0.5 * s, 0.7 * s, 0.35 * s, 'body');
    body.position.y = 1.05 * s;
    g.add(body);
    const head = bx(0.5 * s, 0.5 * s, 0.5 * s, 'head');
    head.position.set(0, 1.65 * s, 0);
    g.add(head);
    for (const [dx, dz] of [[0.18, 0], [-0.18, 0]]) {
      const leg = bx(0.18 * s, 0.7 * s, 0.18 * s, 'leg');
      leg.position.set(dx * s, 0.35 * s, dz * s);
      g.add(leg);
    }
    for (const [dx, dz] of [[0.35, 0], [-0.35, 0]]) {
      const arm = bx(0.15 * s, 0.7 * s, 0.15 * s, 'arm');
      arm.position.set(dx * s, 1.05 * s, dz * s);
      g.add(arm);
    }
  } else {
    // 四足（猪/牛/羊）：现有躯干 + 头 + 4 腿
    const body = bx(0.6 * s, 0.6 * s, 1.0 * s, 'body');
    body.position.y = 0.7 * s;
    g.add(body);
    const head = bx(0.5 * s, 0.5 * s, 0.5 * s, 'head');
    head.position.set(0, 1.15 * s, 0.55 * s);
    g.add(head);
    const legH = 0.4 * s;
    for (const [dx, dz] of [[0.22, 0.35], [-0.22, 0.35], [0.22, -0.35], [-0.22, -0.35]]) {
      const leg = bx(0.18 * s, legH, 0.18 * s, 'leg');
      leg.position.set(dx * s, legH / 2, dz * s);
      g.add(leg);
    }
  }
  for (const m of g.children) { m.castShadow = true; m.userData.isMob = true; }
  return g;
}

export class MobManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.list = [];
    this.spawnTimer = 0;
    this.max = 12;
    this.fireballs = []; // 恶魂火球实体
  }

  spawn(type, x, y, z) {
    const t = MOB_TYPES[type];
    const entry = {
      type, group: getModel(type), x, y, z, vy: 0,
      hw: t.hw, h: t.h, // 碰撞箱尺寸（模型/AI/射线检测共同数据源）
      yaw: Math.random() * Math.PI * 2, speed: 1, wander: 1 + Math.random() * 3,
      health: t.health, maxHealth: t.health, attackCd: 0,
      hostile: t.hostile, neutral: !!t.neutral, flying: !!t.flying, provoked: false,
      damage: t.damage || 0, drop: t.drop,
      // 有限状态机：idle | chase | attack | hurt | dead
      state: 'idle',
      hurtTimer: 0,       // 受击无敌帧/硬直计时
      attackWindup: 0,    // 攻击前摇计时（>0 表示正在蓄力）
      attackAnimT: 0,     // 攻击动作可视化进度
    };
    entry.group.traverse(o => { if (o.isMesh) o.userData.mob = entry; });
    entry.group.position.set(x, y, z);
    this.scene.add(entry.group);
    this.list.push(entry);
    return entry;
  }

  findGroundY(x, z, fromY) {
    for (let y = Math.floor(fromY); y > 0; y--) {
      if (isSolid(this.world.getBlock(Math.floor(x), y, Math.floor(z)))) return y + 1;
    }
    return 3;
  }

  // 从 a 到 b 之间是否有实心方块阻挡（视线检测，用于远程攻击）
  hasLineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const hit = voxelRaycast(
      (x, y, z) => this.world.getBlock(x, y, z),
      ax, ay, az, dx, dy, dz, Math.hypot(dx, dy, dz)
    );
    return hit === null; // 未命中任何方块 = 视线通畅
  }

  // 从生物朝向玩家发射一颗火球（恶魂远程攻击实体）
  spawnFireball(m, playerPos) {
    const dx = playerPos.x - m.x, dy = (playerPos.y + 1.0) - m.y, dz = playerPos.z - m.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const mesh = new THREE.Mesh(FIREBALL_GEO, FIREBALL_MAT);
    mesh.position.set(m.x, m.y + 1.0, m.z);
    this.scene.add(mesh);
    this.fireballs.push({
      mesh,
      x: m.x, y: m.y + 1.0, z: m.z,
      vx: (dx / d) * FIREBALL_SPEED,
      vy: (dy / d) * FIREBALL_SPEED,
      vz: (dz / d) * FIREBALL_SPEED,
      damage: m.damage || 4,
      life: FIREBALL_LIFE,
    });
  }

  // 更新火球：直线飞行、撞实心方块或命中玩家则结算伤害并消失。
  updateFireballs(dt, playerPos, opts) {
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.life -= dt;
      const steps = Math.max(1, Math.ceil((Math.hypot(fb.vx, fb.vy, fb.vz) * dt) / 0.25));
      let dead = fb.life <= 0;
      const sx = fb.vx * dt / steps, sy = fb.vy * dt / steps, sz = fb.vz * dt / steps;
      for (let s = 0; s < steps && !dead; s++) {
        const nx = fb.x + sx, ny = fb.y + sy, nz = fb.z + sz;
        // 撞到实心方块
        if (isSolid(this.world.getBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz)))) { dead = true; break; }
        // 命中玩家碰撞箱附近（以玩家半宽 0.3、身高 1.8 近似）
        const withinXZ = Math.abs(nx - playerPos.x) < 0.45 && Math.abs(nz - playerPos.z) < 0.45;
        const withinY = ny >= playerPos.y && ny <= playerPos.y + 1.8;
        if (withinXZ && withinY) {
          dead = true;
          if (opts.playerDead !== true && opts.onHitPlayer) opts.onHitPlayer(fb.damage);
          break;
        }
        fb.x = nx; fb.y = ny; fb.z = nz;
        fb.mesh.position.set(nx, ny, nz);
      }
      if (dead) {
        this.scene.remove(fb.mesh);
        this.fireballs.splice(i, 1);
      }
    }
  }

  // 生物 AABB 是否与实心方块重叠（与玩家一致，用 physics.js；尺寸按物种）
  collides(m, x, y, z) {
    return boxIntersectsVoxels(playerBox(x, y, z, m.hw, m.h), (cx, cy, cz) => isSolid(this.world.getBlock(cx, cy, cz)));
  }

  tryMove(m, nx, nz) {
    const cx = Math.floor(nx), cz = Math.floor(nz);
    // 1) 水平移动：身体格（头+躯干）不得撞实心
    if (this.collides(m, nx, m.y, nz)) {
      // 尝试上台阶：抬升 1 格后不撞，则站上去
      const stepY = Math.floor(m.y) + 1;
      if (stepY - m.y <= 1.01 && !this.collides(m, nx, stepY + 0.01, nz)) {
        m.x = nx; m.z = nz; m.y = stepY + 0.01;
        return true;
      }
      return false;
    }
    // 2) 脚下必须有支撑（实心），否则不掉下去（可走边缘）
    const footY = Math.floor(m.y - 0.1);
    const ground = isSolid(this.world.getBlock(cx, footY, cz));
    if (!ground) {
      // 允许下到更低的地面（重力会处理），此处不阻挡
    }
    m.x = nx; m.z = nz;
    return true;
  }

  wander(m, dt) {
    m.wander -= dt;
    if (m.wander <= 0) {
      m.wander = 2 + Math.random() * 3;
      m.yaw = Math.random() * Math.PI * 2;
      m.speed = 0.4 + Math.random() * 1.4;
    }
    const nx = m.x + Math.sin(m.yaw) * m.speed * dt;
    const nz = m.z + Math.cos(m.yaw) * m.speed * dt;
    if (!this.tryMove(m, nx, nz)) { m.yaw += Math.PI; m.wander = 1; }
  }

  update(dt, playerPos, opts = {}) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 1;
      if (this.list.length < this.max) this.trySpawn(playerPos, opts.night, opts.dimension);
    }
    this.updateFireballs(dt, playerPos, opts);

    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i];
      const dx = playerPos.x - m.x, dz = playerPos.z - m.z;
      const dy = playerPos.y - m.y;
      const dist = Math.hypot(dx, dz);

      // 受击硬直/无敌帧计时递减
      if (m.hurtTimer > 0) m.hurtTimer -= dt;
      if (m.attackWindup > 0) m.attackWindup -= dt;

      const isHostile = m.hostile || (m.neutral && m.provoked);

      // ---- 有限状态机 ----
      if (m.state === 'dead') {
        // 已死亡（由 damageMob 移除，正常不会走到这）
        continue;
      } else if (m.state === 'hurt') {
        // 受击硬直：短暂停顿后回到追/闲
        if (m.hurtTimer <= 0) {
          m.state = (isHostile && dist < 16) ? 'chase' : 'idle';
        }
        // 受击期间不移动
      } else if (m.state === 'attack') {
        // 攻击前摇：蓄力动画，结束后重新校验距离/视线/存活再结算，杜绝「隔空伤害」
        if (m.attackWindup <= 0) {
          const alive = opts.playerDead !== true;
          const curDist = Math.hypot(playerPos.x - m.x, playerPos.z - m.z);
          const inRange = m.flying ? curDist <= 16 : curDist <= 2.0;
          const losOk = !m.flying ||
            this.hasLineOfSight(m.x, m.y + 0.5, m.z, playerPos.x, playerPos.y + 0.9, playerPos.z);
          if (alive && inRange && losOk) {
            if (m.flying) {
              // 恶魂：发射火球实体，而非远距直接扣血
              this.spawnFireball(m, playerPos);
            } else if (opts.onHitPlayer) {
              opts.onHitPlayer(m.damage);
            }
          }
          m.state = 'chase';
          m.attackCd = m.flying ? 2.2 : 1.0;
        }
      } else if (isHostile && dist < 16) {
        // 追逐状态
        m.state = 'chase';
        m.speed = m.flying ? 3.0 : 2.5;
        m.yaw = Math.atan2(dx, dz);
        const nx = m.x + Math.sin(m.yaw) * m.speed * dt;
        const nz = m.z + Math.cos(m.yaw) * m.speed * dt;
        if (m.flying) {
          // 飞行生物（恶魂）移动也做碰撞检测，避免穿墙；被挡则原地悬停
          if (!this.collides(m, nx, m.y, nz)) { m.x = nx; m.z = nz; }
        } else {
          this.tryMove(m, nx, nz);
        }
        m.attackCd -= dt;
        // 进入攻击范围则转攻击（带前摇）
        const reach = m.flying ? 10 : 1.5;
        if (dist < reach && m.attackCd <= 0) {
          const losOk = !m.flying || this.hasLineOfSight(m.x, m.y + 0.5, m.z, playerPos.x, playerPos.y + 0.9, playerPos.z);
          if (losOk) {
            m.state = 'attack';
            m.attackWindup = m.flying ? 0.6 : 0.25; // 前摇
          } else {
            m.attackCd = 0.5; // 被墙挡住，稍后重试
          }
        }
      } else {
        // 闲逛状态
        m.state = 'idle';
        this.wander(m, dt);
      }

      // 地面生物受重力；飞行生物悬停
      if (m.state !== 'hurt') {
        if (m.flying) {
          m.vy = 0;
          const targetY = playerPos.y + 4 + Math.sin(performance.now() * 0.001 + m.x) * 2;
          m.y += (targetY - m.y) * dt * 0.5;
        } else {
          m.vy -= 24 * dt;
          let ny = m.y + m.vy * dt;
          const gy = this.findGroundY(m.x, m.z, m.y + 1);
          if (ny <= gy) { ny = gy; m.vy = 0; }
          m.y = ny;
        }
      }
      m.group.position.set(m.x, m.y, m.z);
      m.group.rotation.y = m.yaw + Math.PI;

      if (dist > (m.flying ? 60 : 40)) {
        this.scene.remove(m.group);
        this.list.splice(i, 1);
      }
    }
  }

  trySpawn(playerPos, night, dimension = 'overworld') {
    const ang = Math.random() * Math.PI * 2;
    const dist = 8 + Math.random() * 20;
    const x = Math.floor(playerPos.x + Math.cos(ang) * dist);
    const z = Math.floor(playerPos.z + Math.sin(ang) * dist);
    const gy = this.world.heightAt(x, z);
    const ground = this.world.getBlock(x, gy, z);
    const types = Object.keys(MOB_TYPES);

    // 下界：生成僵尸猪人（多为中立）+ 恶魂（飞行敌对）
    if (dimension === 'nether') {
      if (ground === B.AIR || ground === B.LAVA) return;
      const r = Math.random();
      if (r < 0.25) this.spawn('ghast', x + 0.5, gy + 6, z + 0.5);
      else this.spawn('zombie_pigman', x + 0.5, gy + 1, z + 0.5);
      return;
    }

    // 末地：生成末影人（中立，被攻击后反击）
    if (dimension === 'end') {
      if (ground === B.AIR) return;
      if (Math.random() < 0.3) this.spawn('enderman', x + 0.5, gy + 1, z + 0.5);
      return;
    }

    if (night) {
      if (ground === B.AIR || ground === B.WATER) return;
      const hostile = types.filter(t => MOB_TYPES[t].hostile && !MOB_TYPES[t].nether && !MOB_TYPES[t].end);
      const type = hostile[Math.floor(Math.random() * hostile.length)];
      if (type) this.spawn(type, x + 0.5, gy + 1, z + 0.5);
    } else {
      if (ground !== B.GRASS) return;
      const passive = types.filter(t => !MOB_TYPES[t].hostile && !MOB_TYPES[t].nether && !MOB_TYPES[t].end);
      const type = passive[Math.floor(Math.random() * passive.length)];
      if (type) this.spawn(type, x + 0.5, gy + 1, z + 0.5);
    }
  }

  raycast(raycaster) {
    const targets = this.list.map(m => m.group);
    const hit = raycaster.intersectObjects(targets, true)[0];
    return hit ? hit.object.userData.mob : null;
  }

  // 对生物造成伤害；返回被杀死的生物（供掉落），否则 null
  // 受击时进入 hurt 状态（带无敌帧/硬直），避免瞬间连续受击。
  damageMob(entry, damage) {
    if (entry.hurtTimer > 0) return null; // 受击无敌帧内不再结算
    entry.health -= damage;
    // 进入受击硬直状态（短暂）
    entry.state = 'hurt';
    entry.hurtTimer = 0.3;
    entry.attackWindup = 0;
    // 攻击中立生物会激怒它及附近同类（僵尸猪人）
    if (entry.neutral) {
      entry.provoked = true;
      for (const o of this.list) {
        if (o.neutral && o.type === entry.type) {
          const d = Math.hypot(o.x - entry.x, o.z - entry.z);
          if (d < 12) o.provoked = true;
        }
      }
    }
    if (entry.health <= 0) {
      entry.state = 'dead';
      const i = this.list.indexOf(entry);
      if (i >= 0) this.list.splice(i, 1);
      this.scene.remove(entry.group);
      return entry;
    }
    return null;
  }

  clear() {
    for (const m of this.list) this.scene.remove(m.group);
    this.list = [];
    for (const fb of this.fireballs) this.scene.remove(fb.mesh);
    this.fireballs = [];
  }

  clearHostile() {
    this.list = this.list.filter(m => {
      if (m.hostile || m.provoked) { this.scene.remove(m.group); return false; }
      return true;
    });
    for (const fb of this.fireballs) this.scene.remove(fb.mesh);
    this.fireballs = [];
  }
}
