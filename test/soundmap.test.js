import assert from 'node:assert/strict';
import { B } from '../registry.js';
import { blockSoundCategory } from '../soundmap.js';
import { section, check } from './harness.js';

section('soundmap.js');

check('方块材质音效分类', () => {
  assert.equal(blockSoundCategory(B.STONE), 'stone');
  assert.equal(blockSoundCategory(B.DIRT), 'dirt');
  assert.equal(blockSoundCategory(B.GRASS), 'grass');
  assert.equal(blockSoundCategory(B.SAND), 'sand');
  assert.equal(blockSoundCategory(B.LOG), 'wood');
  assert.equal(blockSoundCategory(B.GLASS), 'glass');
  assert.equal(blockSoundCategory(B.LEAVES), 'leaves');
  assert.equal(blockSoundCategory(B.DIAMOND_ORE), 'stone');
  assert.equal(blockSoundCategory(B.DOOR_OPEN), 'wood');
});
