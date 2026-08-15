// 天气状态机（纯逻辑，无 THREE 依赖，可单元测试）。
// 天气：晴 / 雨 / 雪。主世界随机切换（雨在非雪地，雪在雪地生物群系）；下界恒晴。
// 与 Minecraft 1.12 的简化天气：雨影响天空亮度，雪在低温生物群系飘雪。

export const WEATHER = { CLEAR: 'clear', RAIN: 'rain', SNOW: 'snow' };

export class WeatherState {
  constructor() {
    this.state = WEATHER.CLEAR;
    this.timer = 0;      // 距离下次天气切换的剩余秒数
    this.interval = 0;   // 本次天气持续时间（秒）
  }

  // 推进 dt 秒；dimension='nether' 时恒晴。返回是否发生变化。
  update(dt, dimension = 'overworld') {
    if (dimension === 'nether') {
      const changed = this.state !== WEATHER.CLEAR;
      this.state = WEATHER.CLEAR;
      this.timer = 0;
      return changed;
    }
    this.timer -= dt;
    if (this.timer <= 0) {
      // 切换天气：晴天多数，雨/雪随机
      const r = Math.random();
      if (this.state === WEATHER.CLEAR) {
        // 起雨/雪（概率较低，维持晴朗为主）
        if (r < 0.25) this.state = WEATHER.RAIN;
        else if (r < 0.35) this.state = WEATHER.SNOW; // 简化：用户可在雪地看到雪
        else this.state = WEATHER.CLEAR;
      } else {
        this.state = WEATHER.CLEAR; // 天气结束回到晴
      }
      this.interval = 30 + Math.random() * 60;
      this.timer = this.interval;
      return true;
    }
    return false;
  }

  // 主动设置（供测试/调试）
  set(state) {
    this.state = state;
    this.timer = 10;
    this.interval = 10;
  }

  get isRaining() { return this.state === WEATHER.RAIN; }
  get isSnowing() { return this.state === WEATHER.SNOW; }
  get isClear() { return this.state === WEATHER.CLEAR; }
}
