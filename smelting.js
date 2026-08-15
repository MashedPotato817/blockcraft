// 熔炼（纯逻辑）：燃料、熔炼配方、熔炉状态机，可单元测试。

import { B, ITEM } from './registry.js';

export const SMELT_TIME = 10; // 每炉产出耗时（秒）

// 燃料燃烧时间（秒）
export const FUELS = {
  [ITEM.COAL]: 80,
  [ITEM.CHARCOAL]: 80,
  [B.LOG]: 15,
  [B.PLANKS]: 15,
  [ITEM.STICK]: 5,
};

// 熔炼配方：输入 id → 输出 id
export const SMELT = {
  [B.IRON_ORE]: ITEM.IRON_INGOT,
  [B.GOLD_ORE]: ITEM.GOLD_INGOT,
  [B.SAND]: B.GLASS,
  [B.COBBLE]: B.STONE,
  [B.LOG]: ITEM.CHARCOAL,
};

export function fuelTime(id) { return FUELS[id] ?? 0; }
export function smeltResult(id) { return SMELT[id] ?? null; }

export class FurnaceState {
  constructor() {
    this.input = null;   // { id, count } | null
    this.fuel = null;    // { id, count } | null
    this.output = null;  // { id, count } | null
    this.burnLeft = 0;   // 剩余燃烧秒数
    this.progress = 0;   // 0..SMELT_TIME
  }

  get resultId() { return this.input ? smeltResult(this.input.id) : null; }

  // 点燃燃料（需要燃料且未在燃烧），返回是否成功
  ignite() {
    if (this.burnLeft > 0 || !this.fuel) return false;
    const t = fuelTime(this.fuel.id);
    if (t <= 0) return false;
    this.fuel.count -= 1;
    if (this.fuel.count <= 0) this.fuel = null;
    this.burnLeft += t;
    return true;
  }

  // 推进 dt 秒；返回本次是否产出物品
  update(dt) {
    if (this.burnLeft <= 0) { this.progress = 0; return false; }
    this.burnLeft = Math.max(0, this.burnLeft - dt);
    const out = this.resultId;
    if (out == null) return false;
    if (this.output && (this.output.id !== out || this.output.count >= 64)) return false;
    this.progress += dt;
    if (this.progress >= SMELT_TIME) {
      this.progress = 0;
      this.input.count -= 1;
      if (this.input.count <= 0) this.input = null;
      if (this.output && this.output.id === out) this.output.count += 1;
      else this.output = { id: out, count: 1 };
      return true;
    }
    return false;
  }
}
