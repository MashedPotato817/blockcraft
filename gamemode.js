// 游戏模式策略（纯逻辑，无 THREE/DOM 依赖，可单元测试）。
// 集中定义「游戏规则」，供 GameSession / GameModePolicy 消费。
// 对应审查建议：飞行/无敌/物品消耗/挖掘速度由模式决定，不再散落各处硬编码。

export const MODES = { SURVIVAL: 'survival', CREATIVE: 'creative' };

export class GameModePolicy {
  constructor(mode = MODES.SURVIVAL) {
    this.mode = mode;
  }

  isCreative() { return this.mode === MODES.CREATIVE; }
  isSurvival() { return this.mode === MODES.SURVIVAL; }

  // 是否允许飞行（原版：仅创造）
  get canFly() { return this.isCreative(); }

  // 是否免疫所有伤害（原版：创造无敌）
  get invincible() { return this.isCreative(); }

  // 放置方块是否消耗物品（原版：生存消耗，创造不消耗）
  get consumesBlocks() { return this.isSurvival(); }

  // 挖掘是否掉落物品（原版：生存掉落，创造不掉落）
  get dropsOnBreak() { return this.isSurvival(); }

  // 挖掘耗时倍率（创造瞬间破坏；生存按工具硬度）
  get breakTimeMultiplier() { return this.isCreative() ? 0 : 1; }

  toggle() {
    this.mode = this.isCreative() ? MODES.SURVIVAL : MODES.CREATIVE;
    return this.mode;
  }
}
