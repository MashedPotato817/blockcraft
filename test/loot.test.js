import assert from 'node:assert/strict';
import { B, ITEM } from '../registry.js';
import { dropItems, mineSeconds, canHarvest } from '../loot.js';
import { section, check } from './harness.js';

section('loot.js');

check('石头：徒手无掉落，木镐掉落圆石', () => {
  assert.deepEqual(dropItems(B.STONE, null, 0), []);
  assert.deepEqual(dropItems(B.STONE, 'pickaxe', 1), [[B.COBBLE, 1]]);
});

check('草方块：徒手掉落泥土', () => {
  assert.deepEqual(dropItems(B.GRASS, null, 0), [[B.DIRT, 1]]);
});

check('煤矿石：徒手无掉落，木镐掉落煤炭', () => {
  assert.deepEqual(dropItems(B.COAL_ORE, null, 0), []);
  assert.deepEqual(dropItems(B.COAL_ORE, 'pickaxe', 1), [[ITEM.COAL, 1]]);
});

check('钻石矿石：铁镐无掉落，钻石镐掉落钻石', () => {
  assert.deepEqual(dropItems(B.DIAMOND_ORE, 'pickaxe', 3), []);
  assert.deepEqual(dropItems(B.DIAMOND_ORE, 'pickaxe', 4), [[ITEM.DIAMOND, 1]]);
});

check('基岩不可掉落', () => {
  assert.deepEqual(dropItems(B.BEDROCK, 'pickaxe', 4), []);
});

check('挖掘耗时：石头徒手 7.5s，木镐 2.25s', () => {
  assert.equal(mineSeconds(B.STONE, null, 0), 7.5);
  assert.equal(mineSeconds(B.STONE, 'pickaxe', 1), 2.25);
});

check('挖掘耗时：黑曜石钻石镐 75s，铁镐 250s', () => {
  assert.equal(mineSeconds(B.OBSIDIAN, 'pickaxe', 4), 75);
  assert.equal(mineSeconds(B.OBSIDIAN, 'pickaxe', 3), 250);
});

check('canHarvest 规则', () => {
  assert.equal(canHarvest(B.STONE, 'pickaxe', 1), true);
  assert.equal(canHarvest(B.STONE, null, 0), false);
  assert.equal(canHarvest(B.LOG, null, 0), true);
});

check('开门掉落木门', () => {
  assert.deepEqual(dropItems(B.DOOR_OPEN, 'axe', 1), [[B.DOOR, 1]]);
});
