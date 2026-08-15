// 挖掘与掉落规则（纯逻辑，无 THREE 依赖，可在 Node 中单元测试）。
// 基于简化版 Minecraft 1.12：挖掘耗时 = 硬度 × 1.5（正确工具）/ × 5（错误工具或徒手）。

import { B, ITEM } from './registry.js';

const PICKAXE = 'pickaxe', AXE = 'axe', SHOVEL = 'shovel';

const MINING = {
  [B.STONE]:        { hardness: 1.5, tool: PICKAXE, minTier: 1 },
  [B.COBBLE]:       { hardness: 2.0, tool: PICKAXE, minTier: 1 },
  [B.STONE_BRICK]:  { hardness: 1.5, tool: PICKAXE, minTier: 1 },
  [B.MOSSY_COBBLE]: { hardness: 2.0, tool: PICKAXE, minTier: 1 },
  [B.GRASS]:        { hardness: 0.6, tool: SHOVEL, minTier: 0 },
  [B.DIRT]:         { hardness: 0.5, tool: SHOVEL, minTier: 0 },
  [B.SAND]:         { hardness: 0.5, tool: SHOVEL, minTier: 0 },
  [B.GRAVEL]:       { hardness: 0.6, tool: SHOVEL, minTier: 0 },
  [B.CLAY]:         { hardness: 0.6, tool: SHOVEL, minTier: 0 },
  [B.SNOW]:         { hardness: 0.2, tool: SHOVEL, minTier: 0 },
  [B.SANDSTONE]:    { hardness: 0.8, tool: PICKAXE, minTier: 1 },
  [B.LOG]:          { hardness: 2.0, tool: AXE, minTier: 0 },
  [B.PLANKS]:       { hardness: 2.0, tool: AXE, minTier: 0 },
  [B.BOOKSHELF]:    { hardness: 1.5, tool: AXE, minTier: 0 },
  [B.CRAFTING_TABLE]: { hardness: 2.5, tool: AXE, minTier: 0 },
  [B.BRICK]:        { hardness: 2.0, tool: PICKAXE, minTier: 1 },
  [B.FURNACE]:      { hardness: 3.5, tool: PICKAXE, minTier: 1 },
  [B.COAL_ORE]:     { hardness: 3.0, tool: PICKAXE, minTier: 1 },
  [B.IRON_ORE]:     { hardness: 3.0, tool: PICKAXE, minTier: 3 },
  [B.GOLD_ORE]:     { hardness: 3.0, tool: PICKAXE, minTier: 3 },
  [B.LAPIS_ORE]:    { hardness: 3.0, tool: PICKAXE, minTier: 3 },
  [B.REDSTONE_ORE]: { hardness: 3.0, tool: PICKAXE, minTier: 3 },
  [B.DIAMOND_ORE]:  { hardness: 3.0, tool: PICKAXE, minTier: 4 },
  [B.EMERALD_ORE]:  { hardness: 3.0, tool: PICKAXE, minTier: 4 },
  [B.OBSIDIAN]:     { hardness: 50, tool: PICKAXE, minTier: 4 },
  [B.NETHERRACK]:   { hardness: 0.4, tool: PICKAXE, minTier: 1 },
  [B.SOUL_SAND]:        { hardness: 0.5, tool: SHOVEL, minTier: 0 },
  [B.GLOWSTONE]:        { hardness: 0.3, tool: null, minTier: 0 },
  [B.PORTAL]:           { hardness: Infinity, tool: null, minTier: 0 },
  [B.NETHER_BRICK]:     { hardness: 2.0, tool: PICKAXE, minTier: 1 },
  [B.NETHER_QUARTZ_ORE]: { hardness: 3.0, tool: PICKAXE, minTier: 1 },
  [B.TERRACOTTA]:   { hardness: 1.25, tool: PICKAXE, minTier: 1 },
  [B.GLASS]:        { hardness: 0.3, tool: null, minTier: 0 },
  [B.LEAVES]:       { hardness: 0.2, tool: null, minTier: 0 },
  [B.DOOR]:         { hardness: 1.5, tool: AXE, minTier: 0 },
  [B.DOOR_OPEN]:    { hardness: 1.5, tool: AXE, minTier: 0 },
  [B.TRAPDOOR]:     { hardness: 1.5, tool: AXE, minTier: 0 },
  [B.TRAPDOOR_OPEN]:{ hardness: 1.5, tool: AXE, minTier: 0 },
  [B.FENCE]:        { hardness: 1.0, tool: AXE, minTier: 0 },
  [B.CHEST]:        { hardness: 1.5, tool: AXE, minTier: 0 },
  [B.BED]:          { hardness: 0.2, tool: null, minTier: 0 },
  [B.BEDROCK]:      { hardness: Infinity, tool: null, minTier: 0 },
};

// 彩色方块：混凝土 / 混凝土粉末 / 釉面陶瓦（16 元数据）
for (let m = 0; m < 16; m++) {
  MINING[B.CONCRETE + m] = { hardness: 1.8, tool: PICKAXE, minTier: 1 };
  MINING[B.CONCRETE_POWDER + m] = { hardness: 0.5, tool: SHOVEL, minTier: 0 };
  MINING[B.GLAZED_TERRACOTTA + m] = { hardness: 1.4, tool: PICKAXE, minTier: 1 };
}

function info(id) {
  return MINING[id] || { hardness: 1.0, tool: null, minTier: 0 };
}

export function hardness(id) { return info(id).hardness; }

// 是否可掉落（正确工具 + 足够等级）
export function canHarvest(id, toolClass, toolTier) {
  const m = info(id);
  if (m.tool === null || m.minTier === 0) return true;
  return toolClass === m.tool && (toolTier || 0) >= m.minTier;
}

// 挖掘耗时（秒）
export function mineSeconds(id, toolClass, toolTier) {
  const m = info(id);
  if (m.hardness === Infinity) return Infinity;
  const correct = m.tool !== null && m.tool === toolClass && (toolTier || 0) >= Math.max(1, m.minTier);
  return m.hardness * (correct ? 1.5 : 5);
}

// 掉落物（徒手或错误工具 → 无掉落，参照 1.12）
export function dropItems(id, toolClass, toolTier) {
  if (id === B.BEDROCK || id === B.WATER || id === B.LAVA || id === B.PORTAL) return [];
  if (!canHarvest(id, toolClass, toolTier)) return [];
  if (id === B.STONE) return [[B.COBBLE, 1]];
  if (id === B.GRASS) return [[B.DIRT, 1]];
  if (id === B.COAL_ORE) return [[ITEM.COAL, 1]];
  if (id === B.LAPIS_ORE) return [[ITEM.LAPIS, 5]];
  if (id === B.REDSTONE_ORE) return [[ITEM.REDSTONE, 4]];
  if (id === B.DIAMOND_ORE) return [[ITEM.DIAMOND, 1]];
  if (id === B.EMERALD_ORE) return [[ITEM.EMERALD, 1]];
  if (id === B.CLAY) return [[ITEM.CLAY_BALL, 4]];
  if (id === B.BOOKSHELF) return [[ITEM.BOOK, 3]];
  if (id === B.SNOW) return [[ITEM.SNOWBALL, 4]];
  if (id === B.GLASS || id === B.LEAVES) return [];
  if (id === B.DOOR_OPEN) return [[B.DOOR, 1]];
  if (id === B.TRAPDOOR_OPEN) return [[B.TRAPDOOR, 1]];
  if (id === B.NETHER_QUARTZ_ORE) return [[ITEM.QUARTZ, 1]];
  return [[id, 1]];
}
