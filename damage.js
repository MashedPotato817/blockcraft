// 统一伤害系统（纯逻辑，无 THREE/DOM 依赖，可单元测试）。
// 所有伤害必须经由此入口，集中记录伤害来源与类型，
// 并交由 GameModePolicy 决定是否对该目标生效（创造无敌等）。
// 对齐审查建议：禁止在各处直接调用 survival.applyDamage()。

export const DAMAGE_SOURCES = {
  GENERIC: 'generic',
  FALL: 'fall',
  MOB: 'mob',
  FIRE: 'fire',
  LAVA: 'lava',
  SUFFOCATION: 'suffocation',
  STARVATION: 'starvation',
  VOID: 'void',
};

// target：拥有 takeDamage(amount) 或 applyDamage(amount) 方法的对象（如 Survival）
// policy：拥有 invincible 属性的 GameModePolicy
export function applyDamage(target, amount, source = DAMAGE_SOURCES.GENERIC, policy = null) {
  if (amount <= 0) return false;
  if (policy && policy.invincible) return false; // 创造免疫
  if (target && typeof target.takeDamage === 'function') {
    target.takeDamage(amount);
    return true;
  }
  if (target && typeof target.applyDamage === 'function') {
    target.applyDamage(amount);
    return true;
  }
  return false;
}
