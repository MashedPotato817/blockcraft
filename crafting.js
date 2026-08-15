// 合成系统（纯逻辑）：配方注册 + 网格匹配（有形状 / 无形状），可在 Node 中单元测试。

import { B, ITEM } from './registry.js';

// 配方：result = [id, count]；shaped 用 grid（二维数组，0 表示空）；shapeless 用 shapeless 数组。
export const RECIPES = [
  // 基础材料
  { result: [B.PLANKS, 4], grid: [[B.LOG]] },
  { result: [ITEM.STICK, 4], grid: [[B.PLANKS], [B.PLANKS]] },
  { result: [B.CRAFTING_TABLE, 1], grid: [[B.PLANKS, B.PLANKS], [B.PLANKS, B.PLANKS]] },
  { result: [B.FURNACE, 1], grid: [[B.COBBLE, B.COBBLE, B.COBBLE], [B.COBBLE, 0, B.COBBLE], [B.COBBLE, B.COBBLE, B.COBBLE]] },
  { result: [B.PORTAL, 1], grid: [[B.OBSIDIAN, B.OBSIDIAN], [B.OBSIDIAN, B.OBSIDIAN]] },
  { result: [B.TRAPDOOR, 2], grid: [[B.PLANKS, B.PLANKS, B.PLANKS], [B.PLANKS, B.PLANKS, B.PLANKS]] },
];

// 工具配方（木 / 石 / 铁 / 钻石 × 镐 / 斧 / 锹）
const TOOL_MATERIALS = [
  ['wood', B.PLANKS, ITEM.WOOD_PICKAXE, ITEM.WOOD_AXE, ITEM.WOOD_SHOVEL],
  ['stone', B.COBBLE, ITEM.STONE_PICKAXE, ITEM.STONE_AXE, ITEM.STONE_SHOVEL],
  ['iron', ITEM.IRON_INGOT, ITEM.IRON_PICKAXE, ITEM.IRON_AXE, ITEM.IRON_SHOVEL],
  ['diamond', ITEM.DIAMOND, ITEM.DIAMOND_PICKAXE, ITEM.DIAMOND_AXE, ITEM.DIAMOND_SHOVEL],
];
for (const [, mat, pick, axe, shovel] of TOOL_MATERIALS) {
  RECIPES.push({ result: [pick, 1], grid: [[mat, mat, mat], [0, ITEM.STICK, 0], [0, ITEM.STICK, 0]] });
  RECIPES.push({ result: [axe, 1], grid: [[mat, mat, 0], [mat, ITEM.STICK, 0], [0, ITEM.STICK, 0]] });
  RECIPES.push({ result: [shovel, 1], grid: [[mat, 0, 0], [ITEM.STICK, 0, 0], [ITEM.STICK, 0, 0]] });
}

function matchesAt(grid, w, h, pattern, ox, oy) {
  const ph = pattern.length, pw = pattern[0].length;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const p = pattern[y][x];
    const g = grid[(oy + y) * w + (ox + x)];
    if (p === 0) { if (g !== 0) return false; }
    else if (g !== p) return false;
  }
  // pattern 覆盖区域之外必须为空
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inPattern = (y >= oy && y < oy + ph && x >= ox && x < ox + pw);
    if (!inPattern && grid[y * w + x] !== 0) return false;
  }
  return true;
}

function matchShaped(grid, w, h, pattern) {
  const ph = pattern.length, pw = pattern[0].length;
  for (let oy = 0; oy + ph <= h; oy++) {
    for (let ox = 0; ox + pw <= w; ox++) {
      if (matchesAt(grid, w, h, pattern, ox, oy)) return true;
    }
  }
  return false;
}

function matchShapeless(grid, w, h, ingredients) {
  const counts = new Map();
  let total = 0;
  for (let i = 0; i < w * h; i++) {
    const id = grid[i];
    if (id !== 0) { counts.set(id, (counts.get(id) || 0) + 1); total++; }
  }
  if (total !== ingredients.length) return false;
  const ing = new Map();
  for (const id of ingredients) ing.set(id, (ing.get(id) || 0) + 1);
  for (const [id, c] of ing) if ((counts.get(id) || 0) !== c) return false;
  return true;
}

// grid：一维数组（row-major，长度 w*h），0 表示空；返回匹配的配方或 null
export function matchRecipe(grid, w, h) {
  for (const r of RECIPES) {
    if (r.grid) { if (matchShaped(grid, w, h, r.grid)) return r; }
    else if (r.shapeless) { if (matchShapeless(grid, w, h, r.shapeless)) return r; }
  }
  return null;
}

// 配方所需材料（去重后的 [id, count] 列表）
export function recipeIngredients(recipe) {
  const counts = new Map();
  const add = id => { if (id) counts.set(id, (counts.get(id) || 0) + 1); };
  if (recipe.grid) for (const row of recipe.grid) for (const id of row) add(id);
  else if (recipe.shapeless) for (const id of recipe.shapeless) add(id);
  return [...counts].map(([id, c]) => [id, c]);
}

// 物品栏是否足以合成该配方
export function canCraft(recipe, inv) {
  for (const [id, count] of recipeIngredients(recipe)) {
    if (inv.count(id) < count) return false;
  }
  return true;
}

// 直接从物品栏合成，消耗材料并返回 [id, count]；不足返回 null
export function craft(recipe, inv) {
  if (!canCraft(recipe, inv)) return null;
  for (const [id, count] of recipeIngredients(recipe)) inv.remove(id, count);
  return recipe.result;
}
