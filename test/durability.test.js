import assert from 'node:assert/strict';
import { ITEM } from '../registry.js';
import { isTool, toolMaterial, maxDurability, damage, isBroken, durabilityRatio } from '../durability.js';
import { section, check } from './harness.js';

section('durability.js');

check('工具按材质有正确满耐久', () => {
  assert.equal(maxDurability(ITEM.WOOD_PICKAXE), 59);
  assert.equal(maxDurability(ITEM.STONE_AXE), 131);
  assert.equal(maxDurability(ITEM.IRON_SHOVEL), 250);
  assert.equal(maxDurability(ITEM.DIAMOND_PICKAXE), 1561);
});

check('非工具耐久为 0', () => {
  assert.equal(maxDurability(ITEM.COAL), 0);
  assert.equal(isTool(ITEM.STICK), false);
  assert.equal(toolMaterial(ITEM.COAL), null);
});

check('damage 每次减 1，返回剩余耐久', () => {
  const s = { id: ITEM.WOOD_PICKAXE, count: 1, dur: 59 };
  assert.equal(damage(s), 58);
  assert.equal(damage(s), 57);
  assert.equal(s.dur, 57);
});

check('缺省 dur 视为满耐久并递减', () => {
  const s = { id: ITEM.STONE_AXE, count: 1 };
  assert.equal(damage(s), 130);
});

check('耐久耗尽后 isBroken 为 true，damage 返回 0', () => {
  const s = { id: ITEM.WOOD_PICKAXE, count: 1, dur: 1 };
  assert.equal(damage(s), 0);
  assert.equal(isBroken(s), true);
  assert.equal(damage(s), 0); // 再次 damage 仍返回 0
});

check('非工具 damage 返回 -1 且不崩', () => {
  assert.equal(damage({ id: ITEM.COAL, count: 1 }), -1);
});

check('durabilityRatio 范围正确', () => {
  assert.equal(durabilityRatio({ id: ITEM.WOOD_PICKAXE, count: 1, dur: 59 }), 1);
  assert.equal(durabilityRatio({ id: ITEM.WOOD_PICKAXE, count: 1, dur: 30 }), 30 / 59);
  assert.equal(durabilityRatio({ id: ITEM.WOOD_PICKAXE, count: 1, dur: 0 }), 0);
  assert.equal(durabilityRatio({ id: ITEM.COAL, count: 1 }), 1); // 非工具视为满
});
