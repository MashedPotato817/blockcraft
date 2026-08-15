import assert from 'node:assert/strict';
import { Inventory, MAX_STACK, SLOTS } from '../inventory.js';
import { ITEM } from '../registry.js';
import { section, check } from './harness.js';

section('inventory.js');

check('add 放入空格', () => {
  const inv = new Inventory();
  assert.equal(inv.add(5, 3), 0);
  assert.deepEqual(inv.slots[0], { id: 5, count: 3 });
});

check('add 合并到已有栈', () => {
  const inv = new Inventory();
  inv.add(5, 3);
  inv.add(5, 10);
  assert.deepEqual(inv.slots[0], { id: 5, count: 13 });
});

check('add 合并满栈后放入空格', () => {
  const inv = new Inventory();
  inv.slots[0] = { id: 5, count: MAX_STACK - 2 }; // 62
  const left = inv.add(5, 5);
  assert.equal(left, 0);
  assert.equal(inv.slots[0].count, MAX_STACK);
  assert.deepEqual(inv.slots[1], { id: 5, count: 3 });
});

check('add 溢出返回剩余', () => {
  const inv = new Inventory();
  for (let i = 0; i < SLOTS; i++) inv.slots[i] = { id: 9, count: MAX_STACK };
  assert.equal(inv.add(5, 10), 10);
});

check('remove 跨栈移除', () => {
  const inv = new Inventory();
  inv.add(5, 70); // 64 + 6
  const removed = inv.remove(5, 65);
  assert.equal(removed, 65);
  assert.equal(inv.count(5), 5);
});

check('take 取整格与部分', () => {
  const inv = new Inventory();
  inv.add(9, 5);
  assert.deepEqual(inv.take(0), { id: 9, count: 5 });
  assert.equal(inv.slots[0], null);
  inv.add(7, 4);
  assert.deepEqual(inv.take(0, 1), { id: 7, count: 1 });
  assert.equal(inv.slots[0].count, 3);
});

check('toJSON / fromJSON 往返', () => {
  const inv = new Inventory();
  inv.add(3, 10); inv.add(300, 16);
  const clone = Inventory.fromJSON(inv.toJSON());
  assert.deepEqual(clone.slots, inv.slots);
  assert.equal(clone.count(3), 10);
  assert.equal(clone.count(300), 16);
});

check('槽位数量 = 36', () => {
  assert.equal(SLOTS, 36);
});

check('自定义大小物品栏（箱子 27 格）', () => {
  const chest = new Inventory(27);
  assert.equal(chest.slots.length, 27);
  chest.add(5, 10);
  assert.equal(chest.count(5), 10);
});

check('工具栈附带满耐久并在存档往返中保留', () => {
  const inv = new Inventory();
  inv.add(ITEM.WOOD_PICKAXE, 1);
  assert.equal(inv.slots[0].dur, 59);
  const clone = Inventory.fromJSON(inv.toJSON());
  assert.equal(clone.slots[0].dur, 59);
});
