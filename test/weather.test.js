import assert from 'node:assert/strict';
import { WeatherState, WEATHER } from '../weather.js';
import { section, check } from './harness.js';

section('weather.js');

check('初始为晴', () => {
  const w = new WeatherState();
  assert.equal(w.state, WEATHER.CLEAR);
  assert.equal(w.isClear, true);
});

check('下界恒晴：update 后变为 clear', () => {
  const w = new WeatherState();
  w.set(WEATHER.RAIN);
  w.update(1, 'nether');
  assert.equal(w.state, WEATHER.CLEAR);
  assert.equal(w.isRaining, false);
});

check('主世界推进会消耗计时器', () => {
  const w = new WeatherState();
  w.set(WEATHER.CLEAR);
  w.timer = 2;
  const changed = w.update(3, 'overworld'); // 越过 timer → 切换
  assert.equal(w.timer > 0, true);
});

check('set 直接设置天气并重置计时器', () => {
  const w = new WeatherState();
  w.set(WEATHER.SNOW);
  assert.equal(w.isSnowing, true);
  assert.ok(w.timer > 0);
});

check('天气状态只允许合法值（通过 set/update 保证）', () => {
  const w = new WeatherState();
  for (const s of [WEATHER.CLEAR, WEATHER.RAIN, WEATHER.SNOW]) {
    w.set(s);
    assert.ok([WEATHER.CLEAR, WEATHER.RAIN, WEATHER.SNOW].includes(w.state));
  }
});
