import assert from 'node:assert/strict';
import { B, ITEM } from '../registry.js';
import { matchRecipe, canCraft, craft, recipeIngredients } from '../crafting.js';
import { Inventory } from '../inventory.js';
import { section, check } from './harness.js';

section('crafting.js');

function grid2(a) { return [a[0], a[1], a[2], a[3]]; } // 2x2 展平
function grid3(a) { return a.flat(); }

check('原木 → 木板×4', () => {
  const r = matchRecipe(grid2([B.LOG, 0, 0, 0]), 2, 2);
  assert.deepEqual(r.result, [B.PLANKS, 4]);
});

check('木板×2 → 木棍×4', () => {
  const r = matchRecipe(grid2([B.PLANKS, 0, B.PLANKS, 0]), 2, 2);
  assert.deepEqual(r.result, [ITEM.STICK, 4]);
});

check('木板×4 → 工作台', () => {
  const r = matchRecipe(grid2([B.PLANKS, B.PLANKS, B.PLANKS, B.PLANKS]), 2, 2);
  assert.deepEqual(r.result, [B.CRAFTING_TABLE, 1]);
});

check('木镐：3 木板 + 2 木棍（偏移到角落）', () => {
  const g = grid3([
    [B.PLANKS, B.PLANKS, B.PLANKS],
    [0, ITEM.STICK, 0],
    [0, ITEM.STICK, 0],
  ]);
  assert.deepEqual(matchRecipe(g, 3, 3).result, [ITEM.WOOD_PICKAXE, 1]);
  // 偏移一列
  const g2 = grid3([
    [0, B.PLANKS, B.PLANKS],
    [0, 0, ITEM.STICK],
    [0, 0, ITEM.STICK],
  ]);
  // 注意：偏移后 pattern 为 [[plan,plan],[0,stick],[0,stick]] 需能匹配；镐的 pattern 是 3 宽，无法偏移匹配该 2 宽内容
  assert.equal(matchRecipe(g2, 3, 3), null);
});

check('shaped 配方拒绝多余物品', () => {
  const g = grid2([B.PLANKS, B.PLANKS, B.PLANKS, B.PLANKS]);
  // 工作台配方是 2x2 全木板，4 木板正确匹配；改成 3 木板 + 1 泥土应不匹配工作台
  const g2 = grid2([B.PLANKS, B.PLANKS, B.PLANKS, B.DIRT]);
  assert.equal(matchRecipe(g2, 2, 2), null);
});

check('石斧 / 钻石镐', () => {
  const axe = grid3([
    [B.COBBLE, B.COBBLE, 0],
    [B.COBBLE, ITEM.STICK, 0],
    [0, ITEM.STICK, 0],
  ]);
  assert.deepEqual(matchRecipe(axe, 3, 3).result, [ITEM.STONE_AXE, 1]);
  const pick = grid3([
    [ITEM.DIAMOND, ITEM.DIAMOND, ITEM.DIAMOND],
    [0, ITEM.STICK, 0],
    [0, ITEM.STICK, 0],
  ]);
  assert.deepEqual(matchRecipe(pick, 3, 3).result, [ITEM.DIAMOND_PICKAXE, 1]);
});

check('熔炉：8 圆石', () => {
  const g = grid3([
    [B.COBBLE, B.COBBLE, B.COBBLE],
    [B.COBBLE, 0, B.COBBLE],
    [B.COBBLE, B.COBBLE, B.COBBLE],
  ]);
  assert.deepEqual(matchRecipe(g, 3, 3).result, [B.FURNACE, 1]);
});

check('空网格无配方', () => {
  assert.equal(matchRecipe(grid2([0, 0, 0, 0]), 2, 2), null);
});

check('recipeIngredients / canCraft / craft 直接合成', () => {
  const inv = new Inventory();
  inv.add(B.LOG, 1);
  const recipe = { result: [B.PLANKS, 4], grid: [[B.LOG]] };
  assert.deepEqual(recipeIngredients(recipe), [[B.LOG, 1]]);
  assert.equal(canCraft(recipe, inv), true);
  assert.deepEqual(craft(recipe, inv), [B.PLANKS, 4]);
  assert.equal(inv.count(B.LOG), 0);     // 材料被消耗
  assert.equal(inv.count(B.PLANKS), 0);  // craft 仅返回产物，由调用方放入物品栏
});

check('canCraft 材料不足返回 false', () => {
  const inv = new Inventory();
  const recipe = { result: [ITEM.WOOD_PICKAXE, 1], grid: [[B.PLANKS, B.PLANKS, B.PLANKS], [0, ITEM.STICK, 0], [0, ITEM.STICK, 0]] };
  inv.add(B.PLANKS, 3); inv.add(ITEM.STICK, 2);
  assert.equal(canCraft(recipe, inv), true);
  inv.remove(B.PLANKS, 1);
  assert.equal(canCraft(recipe, inv), false);
});
