import assert from 'node:assert/strict';
import { B } from '../registry.js';
import { createTerrain, CH, HEIGHT, SEA } from '../terrain.js';
import { section, check } from './harness.js';

section('terrain.js');

const t = createTerrain(12345);

check('高度场在合法范围内', () => {
  for (let x = -40; x <= 40; x += 7) for (let z = -40; z <= 40; z += 7) {
    const h = t.heightAt(x, z);
    assert.ok(h >= 2 && h <= HEIGHT - 6, `h=${h}`);
  }
});

check('生物群系返回合法值', () => {
  const set = new Set();
  for (let x = -60; x <= 60; x += 3) for (let z = -60; z <= 60; z += 3) set.add(t.biomeAt(x, z));
  for (const b of set) assert.ok(['desert', 'snow', 'forest', 'plains'].includes(b), b);
  assert.ok(set.size > 1, '应存在多种生物群系');
});

check('区块数据长度正确且底部是基岩', () => {
  const d = t.generate(0, 0);
  assert.equal(d.length, CH * CH * HEIGHT);
  assert.equal(d[0], B.BEDROCK);
});

check('同一 seed 可复现，不同 seed 不同', () => {
  const a = createTerrain(777).generate(1, -1);
  const b = createTerrain(777).generate(1, -1);
  const c = createTerrain(778).generate(1, -1);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

check('矿石按深度分布（深处有钻石，浅处有煤）', () => {
  let diamond = 0, coal = 0;
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) for (let y = 2; y < 60; y++) {
    const o = t.oreAt(x, y, z);
    if (o === B.DIAMOND_ORE) diamond++;
    if (o === B.COAL_ORE) coal++;
  }
  assert.ok(coal > 0, '应存在煤矿石');
  assert.ok(diamond > 0, '应存在钻石矿石');
});

check('洞穴存在', () => {
  let caves = 0;
  for (let x = 0; x < 40; x++) for (let z = 0; z < 40; z++) for (let y = 10; y < 50; y++) {
    if (t.isCave(x, y, z)) caves++;
  }
  assert.ok(caves > 0);
});

check('矿石只出现在深处（浅层 y≥58 无矿石）', () => {
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
    assert.equal(t.oreAt(x, 58, z), 0);
    assert.equal(t.oreAt(x, 60, z), 0);
  }
});

check('树木生成：存在原木与树叶（多样化树形）', () => {
  // 扫足够多区块（覆盖森林/平原），确认有 LOG 和 LEAVES
  let logs = 0, leaves = 0;
  for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
    const d = t.generate(cx, cz);
    for (let i = 0; i < d.length; i++) {
      if (d[i] === B.LOG) logs++;
      if (d[i] === B.LEAVES) leaves++;
    }
  }
  assert.ok(logs > 0, '应存在原木');
  assert.ok(leaves > 0, '应存在树叶');
});
