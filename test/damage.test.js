import assert from 'node:assert/strict';
import { applyDamage, DAMAGE_SOURCES } from '../damage.js';
import { GameModePolicy, MODES } from '../gamemode.js';
import { section, check } from './harness.js';

section('damage.js');

const makeTarget = () => ({ hp: 20, applyDamage(a) { this.hp -= a; return this.hp; } });

check('生存模式正常扣血', () => {
  const t = makeTarget();
  const ok = applyDamage(t, 5, DAMAGE_SOURCES.MOB, new GameModePolicy(MODES.SURVIVAL));
  assert.equal(ok, true);
  assert.equal(t.hp, 15);
});

check('创造模式免疫所有伤害', () => {
  const t = makeTarget();
  const ok = applyDamage(t, 5, DAMAGE_SOURCES.MOB, new GameModePolicy(MODES.CREATIVE));
  assert.equal(ok, false);
  assert.equal(t.hp, 20);
});

check('无 policy（null）时正常扣血', () => {
  const t = makeTarget();
  applyDamage(t, 3, DAMAGE_SOURCES.FALL, null);
  assert.equal(t.hp, 17);
});

check('非正数伤害不生效', () => {
  const t = makeTarget();
  assert.equal(applyDamage(t, 0, DAMAGE_SOURCES.FALL), false);
  assert.equal(applyDamage(t, -1, DAMAGE_SOURCES.FALL), false);
  assert.equal(t.hp, 20);
});

check('支持 takeDamage 接口', () => {
  const t = { hp: 10, takeDamage(a) { this.hp -= a; } };
  applyDamage(t, 4, DAMAGE_SOURCES.LAVA, null);
  assert.equal(t.hp, 6);
});
