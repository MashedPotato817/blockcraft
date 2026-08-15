import assert from 'node:assert/strict';
import { B, ITEM } from '../registry.js';
import { AdvancementManager } from '../advancements.js';
import { section, check } from './harness.js';

section('advancements.js');

check('成就触发：获得原木', () => {
  const m = new AdvancementManager();
  assert.deepEqual(m.onEvent({ type: 'pickup', item: B.LOG }).map(a => a.key), ['get_wood']);
  // 重复不重复授予
  assert.equal(m.onEvent({ type: 'pickup', item: B.LOG }).length, 0);
});

check('成就触发：合成工作台 / 石镐', () => {
  const m = new AdvancementManager();
  assert.deepEqual(m.onEvent({ type: 'craft', item: B.CRAFTING_TABLE }).map(a => a.key), ['benchmark']);
  assert.deepEqual(m.onEvent({ type: 'craft', item: ITEM.STONE_PICKAXE }).map(a => a.key), ['stone_pick']);
});

check('成就触发：击杀敌对 / 睡觉', () => {
  const m = new AdvancementManager();
  assert.deepEqual(m.onEvent({ type: 'kill', hostile: true }).map(a => a.key), ['monster_hunter']);
  assert.equal(m.onEvent({ type: 'kill', hostile: false }).length, 0);
  assert.deepEqual(m.onEvent({ type: 'sleep' }).map(a => a.key), ['sweet_dreams']);
});

check('成就触发：熔炼铁锭 / 获得钻石', () => {
  const m = new AdvancementManager();
  assert.deepEqual(m.onEvent({ type: 'smelt', item: ITEM.IRON_INGOT }).map(a => a.key), ['iron_ingot']);
  assert.deepEqual(m.onEvent({ type: 'pickup', item: ITEM.DIAMOND }).map(a => a.key), ['diamonds']);
});

check('成就序列化往返', () => {
  const m = new AdvancementManager();
  m.onEvent({ type: 'sleep' });
  const m2 = new AdvancementManager();
  m2.fromJSON(m.toJSON());
  assert.equal(m2.has('sweet_dreams'), true);
  assert.equal(m2.has('get_wood'), false);
});
