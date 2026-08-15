import assert from 'node:assert/strict';
import { Survival, fallDamage, MAX_HEALTH, MAX_HUNGER } from '../survival.js';
import { section, check } from './harness.js';

section('survival.js');

check('冲刺消耗饥饿', () => {
  const s = new Survival();
  s.update(400, false, true); // 0.1 * 400 = 40 疲劳 = 10 饥饿
  assert.equal(s.hunger, MAX_HUNGER - 10);
});

check('饥饿满时回血', () => {
  const s = new Survival();
  s.health = 10;
  s.update(1, false, false);
  assert.ok(s.health > 10 && s.health <= MAX_HEALTH);
});

check('饥饿为 0 时扣血但不致死', () => {
  const s = new Survival();
  s.hunger = 0; s.health = 5;
  s.update(1, false, false);
  assert.ok(s.health < 5 && s.health >= 1);
});

check('applyDamage 与 heal', () => {
  const s = new Survival();
  s.applyDamage(7);
  assert.equal(s.health, 13);
  s.heal(100);
  assert.equal(s.health, MAX_HEALTH);
});

check('eat 封顶', () => {
  const s = new Survival();
  s.hunger = 10;
  s.eat(100);
  assert.equal(s.hunger, MAX_HUNGER);
});

check('掉落伤害：超过 3 格才受伤', () => {
  assert.equal(fallDamage(2), 0);
  assert.equal(fallDamage(3), 0);
  assert.equal(fallDamage(5), 2);
  assert.equal(fallDamage(10.5), 7.5);
});
