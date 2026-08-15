// 物品栏（纯逻辑）：36 格 = 9 快捷栏 + 27 主物品栏，物品栈上限 64（工具上限 1，附耐久）。

import { isTool, maxDurability } from './durability.js';

export const SLOTS = 36;
export const HOTBAR = 9;
export const MAX_STACK = 64;

// 创建物品栈；工具（上限 1）附带满耐久
function makeStack(id, count = 1) {
  const s = { id, count: Math.min(count, stackLimit(id)) };
  if (isTool(id)) s.dur = maxDurability(id);
  return s;
}

// 物品堆叠上限：工具为 1（每件独立耐久），其余 MAX_STACK
export function stackLimit(id) { return isTool(id) ? 1 : MAX_STACK; }

export class Inventory {
  constructor(size = SLOTS) {
    this.slots = new Array(size).fill(null); // { id, count, dur? } | null
  }

  isEmpty(i) { return this.slots[i] === null; }

  count(id) {
    let n = 0;
    for (const s of this.slots) if (s && s.id === id) n += s.count;
    return n;
  }

  // 放入 count 个 id，返回无法放入的剩余数量（0 = 全部放入）
  add(id, count = 1) {
    let left = count;
    const limit = stackLimit(id);
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      const s = this.slots[i];
      if (s && s.id === id && s.count < limit) {
        const take = Math.min(limit - s.count, left);
        s.count += take; left -= take;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (this.slots[i] === null) {
        const take = Math.min(limit, left);
        this.slots[i] = makeStack(id, take); left -= take;
      }
    }
    return left;
  }

  // 从任意格移除 count 个 id，返回实际移除数
  remove(id, count = 1) {
    let left = count, removed = 0;
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      const s = this.slots[i];
      if (s && s.id === id) {
        const take = Math.min(s.count, left);
        s.count -= take; left -= take; removed += take;
        if (s.count <= 0) this.slots[i] = null;
      }
    }
    return removed;
  }

  // 从指定格取 count 个（默认整格），返回一个含 dur 的栈或 null
  take(i, count = Infinity) {
    const s = this.slots[i];
    if (!s) return null;
    const take = Math.min(s.count, count);
    const out = { id: s.id, count: take };
    if (s.dur !== undefined) out.dur = s.dur;
    s.count -= take;
    if (s.count <= 0) this.slots[i] = null;
    return out;
  }

  // 放入指定格（合并 / 覆盖），返回剩余无法放入数量
  put(i, id, count) {
    if (i < 0 || i >= this.slots.length) return count;
    let left = count;
    const limit = stackLimit(id);
    const s = this.slots[i];
    if (s && s.id === id && s.count < limit) {
      const take = Math.min(limit - s.count, left);
      s.count += take; left -= take;
    } else if (!s) {
      const take = Math.min(limit, left);
      this.slots[i] = makeStack(id, take); left -= take;
    }
    return left;
  }

  // 放入一个完整的栈对象（携带 dur），返回剩余无法放入的 count
  putStack(i, stack) {
    if (i < 0 || i >= this.slots.length || !stack) return stack ? stack.count : 0;
    const s = this.slots[i];
    const limit = stackLimit(stack.id);
    let left = stack.count;
    if (s && s.id === stack.id && s.count < limit) {
      const take = Math.min(limit - s.count, left);
      s.count += take; left -= take;
      // 同物品合并时不覆盖已有耐久
    } else if (!s) {
      const take = Math.min(limit, left);
      this.slots[i] = { id: stack.id, count: take };
      if (stack.dur !== undefined && isTool(stack.id)) this.slots[i].dur = stack.dur;
      left -= take;
    }
    return left;
  }

  // 向物品栏任意空位放入完整栈（携带 dur），返回剩余
  addStack(stack) {
    if (!stack) return 0;
    let obj = { id: stack.id, count: stack.count };
    if (stack.dur !== undefined && isTool(stack.id)) obj.dur = stack.dur;
    let left = stack.count;
    // 先尝试合并到同类栈（工具 limit 1 不会合并）
    const limit = stackLimit(stack.id);
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      const s = this.slots[i];
      if (s && s.id === stack.id && s.count < limit) {
        const take = Math.min(limit - s.count, left);
        s.count += take; left -= take;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (this.slots[i] === null) {
        const take = Math.min(limit, left);
        this.slots[i] = { id: obj.id, count: take };
        if (obj.dur !== undefined) this.slots[i].dur = obj.dur;
        left -= take;
      }
    }
    return left;
  }

  toJSON() { return this.slots.map(s => s ? (s.dur !== undefined ? [s.id, s.count, s.dur] : [s.id, s.count]) : null); }

  static fromJSON(arr) {
    const inv = new Inventory(Array.isArray(arr) ? arr.length : SLOTS);
    if (Array.isArray(arr)) {
      arr.forEach((v, i) => {
        if (Array.isArray(v)) {
          let s = makeStack(v[0], v[1]);
          if (v.length > 2 && v[2] !== undefined) s.dur = v[2];
          inv.slots[i] = s;
        }
      });
    }
    return inv;
  }
}
