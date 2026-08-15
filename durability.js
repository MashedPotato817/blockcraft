// 工具耐久（纯逻辑，无 THREE 依赖，可单元测试）。
// 对齐原版 1.12：耐久按材质区分，每次挖掘/攻击消耗 1 点，归零即损坏。
// 这里把「耐久值」作为物品栈上的可选字段 dur 存储（工具堆叠上限为 1，故每件独立）。

import { ITEM } from './registry.js';

// 各材质工具的最大耐久（对齐 1.12）
const DURABILITY = {
  wood: 59,
  stone: 131,
  iron: 250,
  gold: 32,
  diamond: 1561,
};

// 工具 id → 材质
const TOOL_MATERIAL = {
  [ITEM.WOOD_PICKAXE]: 'wood', [ITEM.WOOD_AXE]: 'wood', [ITEM.WOOD_SHOVEL]: 'wood',
  [ITEM.STONE_PICKAXE]: 'stone', [ITEM.STONE_AXE]: 'stone', [ITEM.STONE_SHOVEL]: 'stone',
  [ITEM.IRON_PICKAXE]: 'iron', [ITEM.IRON_AXE]: 'iron', [ITEM.IRON_SHOVEL]: 'iron',
  [ITEM.DIAMOND_PICKAXE]: 'diamond', [ITEM.DIAMOND_AXE]: 'diamond', [ITEM.DIAMOND_SHOVEL]: 'diamond',
};

export function isTool(id) { return Object.prototype.hasOwnProperty.call(TOOL_MATERIAL, id); }

export function toolMaterial(id) { return TOOL_MATERIAL[id] || null; }

// 工具满耐久；非工具或未知返回 0
export function maxDurability(id) {
  const m = toolMaterial(id);
  return m ? DURABILITY[m] : 0;
}

// 消耗 1 点耐久，返回剩余耐久；若已损坏返回 -1。
// stack 为 { id, count, dur } 形式（dur 缺省视为满耐久）。
export function damage(stack, amount = 1) {
  if (!stack || !isTool(stack.id)) return -1;
  const max = maxDurability(stack.id);
  const cur = (stack.dur === undefined) ? max : stack.dur;
  const next = cur - amount;
  stack.dur = next <= 0 ? 0 : next; // 总是落盘，损坏记为 0
  return next <= 0 ? 0 : next;
}

// 工具是否已损坏
export function isBroken(stack) {
  if (!stack || !isTool(stack.id)) return false;
  const max = maxDurability(stack.id);
  const cur = (stack.dur === undefined) ? max : stack.dur;
  return cur <= 0;
}

// 剩余耐久占比（0~1），供 HUD 显示耐久条
export function durabilityRatio(stack) {
  const m = maxDurability(stack && stack.id);
  if (!m) return 1;
  const cur = (stack.dur === undefined) ? m : stack.dur;
  return Math.max(0, Math.min(1, cur / m));
}
