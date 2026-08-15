import assert from 'node:assert/strict';
import { GameModePolicy, MODES } from '../gamemode.js';
import { section, check } from './harness.js';

section('gamemode.js');

check('创造模式策略：可飞、无敌、不消耗方块、瞬间破坏、不掉落', () => {
  const p = new GameModePolicy(MODES.CREATIVE);
  assert.equal(p.canFly, true);
  assert.equal(p.invincible, true);
  assert.equal(p.consumesBlocks, false);
  assert.equal(p.dropsOnBreak, false);
  assert.equal(p.breakTimeMultiplier, 0);
});

check('生存模式策略：不可飞、非无敌、消耗方块、正常破坏、掉落', () => {
  const p = new GameModePolicy(MODES.SURVIVAL);
  assert.equal(p.canFly, false);
  assert.equal(p.invincible, false);
  assert.equal(p.consumesBlocks, true);
  assert.equal(p.dropsOnBreak, true);
  assert.equal(p.breakTimeMultiplier, 1);
});

check('toggle 在两种模式间切换', () => {
  const p = new GameModePolicy(MODES.SURVIVAL);
  assert.equal(p.toggle(), MODES.CREATIVE);
  assert.equal(p.toggle(), MODES.SURVIVAL);
});
