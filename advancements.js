// 成就系统（纯逻辑）：触发匹配与授予，可单元测试。

import { B, ITEM } from './registry.js';

export const ADVANCEMENTS = [
  { key: 'get_wood', title: '获得木头', desc: '采集一块原木', trigger: { type: 'pickup', item: B.LOG } },
  { key: 'benchmark', title: '合成台', desc: '合成一个工作台', trigger: { type: 'craft', item: B.CRAFTING_TABLE } },
  { key: 'stone_pick', title: '石器时代', desc: '合成一把石镐', trigger: { type: 'craft', item: ITEM.STONE_PICKAXE } },
  { key: 'iron_ingot', title: '钢铁', desc: '炼出一块铁锭', trigger: { type: 'smelt', item: ITEM.IRON_INGOT } },
  { key: 'diamonds', title: '钻石！', desc: '获得一颗钻石', trigger: { type: 'pickup', item: ITEM.DIAMOND } },
  { key: 'monster_hunter', title: '怪物猎人', desc: '击杀一只敌对生物', trigger: { type: 'kill', hostile: true } },
  { key: 'sweet_dreams', title: '好梦', desc: '在床上睡一觉', trigger: { type: 'sleep' } },
];

function matchTrigger(t, e) {
  if (!t) return false;
  if (t.type === 'pickup' || t.type === 'craft' || t.type === 'smelt') {
    return e.type === t.type && e.item === t.item;
  }
  if (t.type === 'kill') return e.type === 'kill' && (t.hostile ? !!e.hostile : true);
  if (t.type === 'sleep') return e.type === 'sleep';
  return false;
}

export class AdvancementManager {
  constructor() { this.granted = new Set(); }

  has(key) { return this.granted.has(key); }

  grant(key) {
    if (this.granted.has(key)) return null;
    const a = ADVANCEMENTS.find(x => x.key === key);
    if (!a) return null;
    this.granted.add(key);
    return a;
  }

  // 处理事件，返回本次新获得的成就列表
  onEvent(event) {
    const out = [];
    for (const a of ADVANCEMENTS) {
      if (this.granted.has(a.key)) continue;
      if (matchTrigger(a.trigger, event)) { this.granted.add(a.key); out.push(a); }
    }
    return out;
  }

  toJSON() { return [...this.granted]; }
  fromJSON(arr) { this.granted = new Set(Array.isArray(arr) ? arr : []); }
}
