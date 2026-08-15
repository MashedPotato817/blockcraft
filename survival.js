// 生存模型（纯逻辑）：生命 / 饥饿 / 疲劳，参照简化版 Minecraft 1.12。

export const MAX_HEALTH = 20; // 半颗心为单位，20 = 10 颗心
export const MAX_HUNGER = 20;
const EXHAUSTION_PER_HUNGER = 4;

export class Survival {
  constructor() {
    this.health = MAX_HEALTH;
    this.hunger = MAX_HUNGER;
    this.exhaustion = 0; // 疲劳值；进食的饱食度暂存为负疲劳
  }

  addExhaustion(amount) {
    this.exhaustion += amount;
    while (this.exhaustion >= EXHAUSTION_PER_HUNGER) {
      this.exhaustion -= EXHAUSTION_PER_HUNGER;
      if (this.hunger > 0) this.hunger -= 1;
    }
  }

  update(dt, moving = false, sprinting = false) {
    let rate = 0;
    if (sprinting) rate = 0.1;
    else if (moving) rate = 0.01;
    if (rate) this.addExhaustion(rate * dt);

    // 饥饿接近满时缓慢回血
    if (this.hunger >= 18 && this.health < MAX_HEALTH) {
      this.health = Math.min(MAX_HEALTH, this.health + 0.4 * dt);
    }
    // 饥饿为 0 时缓慢扣血（不致死，最低 1）
    if (this.hunger <= 0 && this.health > 1) {
      this.health = Math.max(1, this.health - 0.4 * dt);
    }
  }

  applyDamage(d) { this.health = Math.max(0, this.health - d); return this.health; }
  heal(h) { this.health = Math.min(MAX_HEALTH, this.health + h); }

  eat(hungerVal, saturation = 0) {
    this.hunger = Math.min(MAX_HUNGER, this.hunger + hungerVal);
    this.exhaustion -= saturation; // 饱食度作为缓冲
  }

  get dead() { return this.health <= 0; }
}

// 掉落伤害（半颗心）：坠落距离超过 3 格才开始受伤
export function fallDamage(fallDistance) {
  return Math.max(0, fallDistance - 3);
}
