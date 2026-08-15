import assert from 'node:assert/strict';
import { B, ITEM, isSolid, isOpaque } from '../registry.js';
import { createTerrain, CH, HEIGHT } from '../terrain.js';
import { dropItems } from '../loot.js';
import { section, check } from './harness.js';

section('nether');

check('下界地形：下界岩/石英矿，无草无水', () => {
  const t = createTerrain(999, 'nether');
  const d = t.generate(0, 0);
  assert.equal(d.length, CH * CH * HEIGHT);
  let netherrack = 0, quartz = 0;
  for (let i = 0; i < d.length; i++) {
    if (d[i] === B.NETHERRACK) netherrack++;
    if (d[i] === B.NETHER_QUARTZ_ORE) quartz++;
  }
  assert.ok(netherrack > 0, '应存在下界岩');
  assert.ok(quartz > 0, '应存在下界石英矿');
  assert.equal(d.includes(B.GRASS), false);
  assert.equal(d.includes(B.WATER), false);
  assert.equal(d.includes(B.STONE), false);
});

check('传送门：可穿过、透明、无掉落', () => {
  assert.equal(isSolid(B.PORTAL), false);
  assert.equal(isOpaque(B.PORTAL), false);
  assert.deepEqual(dropItems(B.PORTAL, 'pickaxe', 4), []);
});

check('下界石英矿掉落石英', () => {
  assert.deepEqual(dropItems(B.NETHER_QUARTZ_ORE, 'pickaxe', 1), [[ITEM.QUARTZ, 1]]);
});

check('末地地形：末地石表面，无草/水/石头', () => {
  const t = createTerrain(777, 'end');
  const d = t.generate(0, 0);
  assert.equal(d.length, CH * CH * HEIGHT);
  let endstone = 0;
  for (let i = 0; i < d.length; i++) if (d[i] === B.END_STONE) endstone++;
  assert.ok(endstone > 0, '应存在末地石');
  assert.equal(d.includes(B.GRASS), false);
  assert.equal(d.includes(B.WATER), false);
  assert.equal(d.includes(B.STONE), false);
  assert.equal(d.includes(B.NETHERRACK), false);
});

check('末地石方块查询', () => {
  assert.equal(isSolid(B.END_STONE), true);
});
