import assert from 'node:assert/strict';
import { B, ITEM } from '../registry.js';
import { fuelTime, smeltResult, FurnaceState, SMELT_TIME } from '../smelting.js';
import { section, check } from './harness.js';

section('smelting.js');

check('熔炼配方映射', () => {
  assert.equal(smeltResult(B.IRON_ORE), ITEM.IRON_INGOT);
  assert.equal(smeltResult(B.GOLD_ORE), ITEM.GOLD_INGOT);
  assert.equal(smeltResult(B.SAND), B.GLASS);
  assert.equal(smeltResult(B.COBBLE), B.STONE);
  assert.equal(smeltResult(B.LOG), ITEM.CHARCOAL);
  assert.equal(smeltResult(B.DIRT), null);
});

check('燃料燃烧时间', () => {
  assert.equal(fuelTime(ITEM.COAL), 80);
  assert.equal(fuelTime(B.LOG), 15);
  assert.equal(fuelTime(B.DIRT), 0);
});

check('熔炉：铁矿 + 煤 → 铁锭', () => {
  const f = new FurnaceState();
  f.input = { id: B.IRON_ORE, count: 3 };
  f.fuel = { id: ITEM.COAL, count: 1 };
  assert.equal(f.ignite(), true);
  assert.equal(f.burnLeft, 80);
  // 烧 10 秒产 1 个铁锭
  assert.equal(f.update(SMELT_TIME), true);
  assert.deepEqual(f.output, { id: ITEM.IRON_INGOT, count: 1 });
  assert.equal(f.input.count, 2);
});

check('熔炉：产出堆叠与上限', () => {
  const f = new FurnaceState();
  f.input = { id: B.SAND, count: 5 };
  f.fuel = { id: ITEM.COAL, count: 1 };
  f.ignite();
  for (let i = 0; i < 5; i++) f.update(SMELT_TIME);
  assert.equal(f.output.count, 5);
  assert.equal(f.input, null);
});

check('熔炉：无燃料不产出', () => {
  const f = new FurnaceState();
  f.input = { id: B.IRON_ORE, count: 1 };
  f.fuel = { id: B.DIRT, count: 1 }; // 泥土不能当燃料
  assert.equal(f.ignite(), false);
  assert.equal(f.update(SMELT_TIME), false);
  assert.equal(f.output, null);
});
