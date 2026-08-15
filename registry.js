// 方块 / 物品注册表（1.12 风格数值 ID）。
// - 单一元数据方块：内部 id = 1.12 数值 id（对齐历史版本）
// - 彩色方块（16 元数据）：内部 id = 基值 + meta（从 300 起分配，避免与 1.12 数值冲突）
// - 每个条目带 legacy { id, meta } 记录对应 1.12 的数值 id 与元数据，供查阅与后续精确对齐。

export const DYE = [
  { name: '白色', color: '#e9e8e6' },
  { name: '橙色', color: '#f07a20' },
  { name: '品红', color: '#c24fd8' },
  { name: '淡蓝', color: '#6cc6e8' },
  { name: '黄色', color: '#e7d83d' },
  { name: '黄绿', color: '#6fce3a' },
  { name: '粉红', color: '#f0a3b0' },
  { name: '灰色', color: '#4d4f52' },
  { name: '淡灰', color: '#a3a7ab' },
  { name: '青色', color: '#1e9aa8' },
  { name: '紫色', color: '#8b4fc4' },
  { name: '蓝色', color: '#3546c8' },
  { name: '棕色', color: '#7a5230' },
  { name: '绿色', color: '#4f7a2d' },
  { name: '红色', color: '#a83232' },
  { name: '黑色', color: '#1e2024' },
];

export const B = {
  AIR: 0, STONE: 1, GRASS: 2, DIRT: 3, COBBLE: 4, PLANKS: 5, BEDROCK: 7,
  WATER: 9, LAVA: 11, SAND: 12, GRAVEL: 13, GOLD_ORE: 14, IRON_ORE: 15,
  COAL_ORE: 16, LOG: 17, LEAVES: 18, GLASS: 20, LAPIS_ORE: 21, SANDSTONE: 24,
  BED: 26, BRICK: 45, BOOKSHELF: 47, MOSSY_COBBLE: 48, OBSIDIAN: 49, CHEST: 54, DIAMOND_ORE: 56,
  CRAFTING_TABLE: 58, FURNACE: 61, DOOR: 64, REDSTONE_ORE: 73, SNOW: 80, CLAY: 82, FENCE: 85,
  NETHERRACK: 87, SOUL_SAND: 88, GLOWSTONE: 89, PORTAL: 90, STONE_BRICK: 98,
  NETHER_BRICK: 112, EMERALD_ORE: 129, NETHER_QUARTZ_ORE: 153, TERRACOTTA: 172,
  CONCRETE: 300, CONCRETE_POWDER: 316, GLAZED_TERRACOTTA: 332, DOOR_OPEN: 350,
  TRAPDOOR: 360, TRAPDOOR_OPEN: 361, END_STONE: 121,
};

// 物品数值 ID（从 1000 起，避免与方块 ID 冲突；1.12 中 block/item 共享数值空间）
export const ITEM = {
  STICK: 1000, COAL: 1001, CHARCOAL: 1002, IRON_INGOT: 1003, GOLD_INGOT: 1004,
  DIAMOND: 1005, EMERALD: 1006, LAPIS: 1007, REDSTONE: 1008, CLAY_BALL: 1009,
  BRICK_ITEM: 1010, BOOK: 1011, APPLE: 1012, SNOWBALL: 1013,
  WOOD_PICKAXE: 1020, STONE_PICKAXE: 1021, IRON_PICKAXE: 1022, DIAMOND_PICKAXE: 1023,
  WOOD_AXE: 1024, STONE_AXE: 1025, IRON_AXE: 1026, DIAMOND_AXE: 1027,
  WOOD_SHOVEL: 1028, STONE_SHOVEL: 1029, IRON_SHOVEL: 1030, DIAMOND_SHOVEL: 1031,
  ROTTEN_FLESH: 1040, BONE: 1041, GUNPOWDER: 1042, STRING: 1043,
  PORKCHOP: 1044, BEEF: 1045, MUTTON: 1046, CHICKEN: 1047, LEATHER: 1048, FEATHER: 1049,
  QUARTZ: 1050,
};

const BLOCKS = [];
function add(b) { BLOCKS.push(b); }

/* ---- 地形 / 基础 ---- */
add({ id: B.GRASS,    name: '草方块',   css: '#6fae43', tex: { kind: 'grass' },  legacy: { id: 2 } });
add({ id: B.DIRT,     name: '泥土',     css: '#8b5a2b', tex: { kind: 'dirt' },   legacy: { id: 3 } });
add({ id: B.STONE,    name: '石头',     css: '#8a9099', tex: { kind: 'stone' },  legacy: { id: 1 } });
add({ id: B.COBBLE,   name: '圆石',     css: '#76777c', tex: { kind: 'cobble' }, legacy: { id: 4 } });
add({ id: B.PLANKS,   name: '木板',     css: '#a67c43', tex: { kind: 'planks' }, legacy: { id: 5 } });
add({ id: B.BRICK,    name: '砖块',     css: '#a5523c', tex: { kind: 'brick' },  legacy: { id: 45 } });
add({ id: B.GLASS,    name: '玻璃',     css: '#cfe8ef', tex: { kind: 'glass' },  transparent: true, legacy: { id: 20 } });
add({ id: B.SAND,     name: '沙子',     css: '#d8c08a', tex: { kind: 'noise', base: '#d8c08a', seed: 29, amt: 0.3 }, legacy: { id: 12 } });
add({ id: B.LOG,      name: '原木',     css: '#7a5a35', tex: { kind: 'log' },    legacy: { id: 17 } });
add({ id: B.LEAVES,   name: '树叶',     css: '#3c7d33', tex: { kind: 'leaves' }, legacy: { id: 18 } });
add({ id: B.SANDSTONE,name: '砂岩',     css: '#d6c49a', tex: { kind: 'sandstone' }, legacy: { id: 24 } });
add({ id: B.BED,       name: '床',       css: '#c03232', tex: { kind: 'bed' }, legacy: { id: 26 } });
add({ id: B.SNOW,     name: '雪块',     css: '#eef4f8', tex: { kind: 'noise', base: '#eef4f8', seed: 59, amt: 0.15 }, legacy: { id: 80 } });
add({ id: B.WATER,    name: '水',       css: '#4a8fd0', tex: { kind: 'water' },  transparent: true, legacy: { id: 9 } });
add({ id: B.BEDROCK,  name: '基岩',     css: '#3a3a3a', tex: { kind: 'noise', base: '#3c3c40', seed: 67, amt: 0.7 }, breakable: false, legacy: { id: 7 } });
add({ id: B.LAVA,     name: '熔岩',     css: '#e8781f', tex: { kind: 'lava' },   legacy: { id: 11 } });

/* ---- 矿石 ---- */
add({ id: B.COAL_ORE,    name: '煤矿石',   css: '#1f1f22', tex: { kind: 'ore', ore: '#1f1f22' }, legacy: { id: 16 } });
add({ id: B.IRON_ORE,    name: '铁矿石',   css: '#d8b28a', tex: { kind: 'ore', ore: '#d8b28a' }, legacy: { id: 15 } });
add({ id: B.GOLD_ORE,    name: '金矿石',   css: '#f4d03f', tex: { kind: 'ore', ore: '#f4d03f' }, legacy: { id: 14 } });
add({ id: B.LAPIS_ORE,   name: '青金石矿', css: '#3b4bb8', tex: { kind: 'ore', ore: '#3b4bb8' }, legacy: { id: 21 } });
add({ id: B.REDSTONE_ORE,name: '红石矿',   css: '#c83232', tex: { kind: 'ore', ore: '#c83232' }, legacy: { id: 73 } });
add({ id: B.DIAMOND_ORE, name: '钻石矿',   css: '#57d9d9', tex: { kind: 'ore', ore: '#57d9d9' }, legacy: { id: 56 } });
add({ id: B.EMERALD_ORE, name: '绿宝石矿', css: '#37c356', tex: { kind: 'ore', ore: '#37c356' }, legacy: { id: 129 } });

/* ---- 建筑 / 功能方块 ---- */
add({ id: B.GRAVEL,        name: '沙砾',   css: '#8b8584', tex: { kind: 'speckle', base: '#8b8584', seed: 71 }, legacy: { id: 13 } });
add({ id: B.CLAY,          name: '黏土块', css: '#9aa0ac', tex: { kind: 'noise', base: '#9aa0ac', seed: 82, amt: 0.2 }, legacy: { id: 82 } });
add({ id: B.OBSIDIAN,      name: '黑曜石', css: '#1c1226', tex: { kind: 'obsidian' }, legacy: { id: 49 } });
add({ id: B.CHEST,         name: '箱子',   css: '#a67c43', tex: { kind: 'chest' }, legacy: { id: 54 } });
add({ id: B.DOOR,          name: '木门',   css: '#8a5a35', tex: { kind: 'door' }, legacy: { id: 64 } });
add({ id: B.DOOR_OPEN,     name: '木门（开）', css: '#a9804c', tex: { kind: 'doorOpen' }, solid: false, legacy: { id: 64, meta: 4 } });
add({ id: B.TRAPDOOR,       name: '活板门',     css: '#8a5a35', tex: { kind: 'trapdoor' }, legacy: { id: 96 } });
add({ id: B.TRAPDOOR_OPEN,  name: '活板门（开）', css: '#a9804c', tex: { kind: 'trapdoorOpen' }, solid: false, legacy: { id: 96, meta: 4 } });
add({ id: B.FENCE,         name: '栅栏',   css: '#8a5a35', tex: { kind: 'fence' }, legacy: { id: 85 } });
add({ id: B.BOOKSHELF,     name: '书架',   css: '#a67c43', tex: { kind: 'bookshelf' }, legacy: { id: 47 } });
add({ id: B.STONE_BRICK,   name: '石砖',   css: '#7f8185', tex: { kind: 'stonebrick' }, legacy: { id: 98 } });
add({ id: B.MOSSY_COBBLE,  name: '苔石',   css: '#6b7d53', tex: { kind: 'mossycobble' }, legacy: { id: 48 } });
add({ id: B.CRAFTING_TABLE,name: '工作台', css: '#9c6b3a', tex: { kind: 'crafting' }, legacy: { id: 58 } });
add({ id: B.FURNACE,       name: '熔炉',   css: '#7f8185', tex: { kind: 'furnace' }, legacy: { id: 61 } });
add({ id: B.NETHERRACK,    name: '下界岩', css: '#6b3a3a', tex: { kind: 'noise', base: '#6b3a3a', seed: 87, amt: 0.5 }, legacy: { id: 87 } });
add({ id: B.SOUL_SAND,     name: '灵魂沙', css: '#5a4a3a', tex: { kind: 'noise', base: '#5a4a3a', seed: 88, amt: 0.3 }, legacy: { id: 88 } });
add({ id: B.GLOWSTONE,     name: '萤石',   css: '#e8c060', tex: { kind: 'glowstone' }, legacy: { id: 89 } });
add({ id: B.PORTAL,        name: '传送门', css: '#7a3ac8', tex: { kind: 'portal' }, transparent: true, solid: false, legacy: { id: 90 } });
add({ id: B.NETHER_BRICK,  name: '下界砖', css: '#3a1a1a', tex: { kind: 'netherbrick' }, legacy: { id: 112 } });
add({ id: B.NETHER_QUARTZ_ORE, name: '下界石英矿', css: '#e8e0d0', tex: { kind: 'netherquartz' }, legacy: { id: 153 } });
add({ id: B.TERRACOTTA,    name: '陶瓦',   css: '#985e3f', tex: { kind: 'noise', base: '#985e3f', seed: 172, amt: 0.2 }, legacy: { id: 172 } });
add({ id: B.END_STONE,       name: '末地石', css: '#e8e5c0', tex: { kind: 'noise', base: '#e8e5c0', seed: 121, amt: 0.3 }, legacy: { id: 121 } });

/* ---- 1.12 特色：16 色彩色方块（元数据 0..15） ---- */
DYE.forEach((d, meta) => add({
  id: B.CONCRETE + meta, name: d.name + '混凝土',
  css: d.color, tex: { kind: 'concrete', base: d.color, seed: 300 + meta }, legacy: { id: 251, meta },
}));
DYE.forEach((d, meta) => add({
  id: B.CONCRETE_POWDER + meta, name: d.name + '混凝土粉末',
  css: d.color, tex: { kind: 'powder', base: d.color, seed: 316 + meta }, legacy: { id: 252, meta },
}));
DYE.forEach((d, meta) => add({
  id: B.GLAZED_TERRACOTTA + meta, name: d.name + '釉面陶瓦',
  css: d.color, tex: { kind: 'glazed', base: d.color, seed: 332 + meta }, legacy: { id: 235, meta },
}));

/* ---- 查询辅助 ---- */
const byId = new Map(BLOCKS.map(b => [b.id, b]));

export { BLOCKS };
export function block(id) { return byId.get(id) || null; }
export function isOpaque(id) { if (id === B.AIR) return false; const b = byId.get(id); return b ? !b.transparent : true; }
export function isSolid(id) {
  if (id === B.AIR) return false;
  const b = byId.get(id);
  return b ? b.solid !== false : true;
}
export function isBreakable(id) { const b = byId.get(id); return b ? b.breakable !== false : true; }

/* ---- 物品注册表 ---- */
const TIERS = { wood: 1, stone: 2, iron: 3, diamond: 4 };

export const ITEMS = [
  { id: ITEM.STICK,      name: '木棍',   css: '#8a6538' },
  { id: ITEM.COAL,       name: '煤炭',   css: '#1f1f22' },
  { id: ITEM.CHARCOAL,   name: '木炭',   css: '#2c2a26' },
  { id: ITEM.IRON_INGOT, name: '铁锭',   css: '#d8d8d8' },
  { id: ITEM.GOLD_INGOT, name: '金锭',   css: '#f4d03f' },
  { id: ITEM.DIAMOND,    name: '钻石',   css: '#57d9d9' },
  { id: ITEM.EMERALD,    name: '绿宝石', css: '#37c356' },
  { id: ITEM.LAPIS,      name: '青金石', css: '#3b4bb8' },
  { id: ITEM.REDSTONE,   name: '红石粉', css: '#c83232' },
  { id: ITEM.CLAY_BALL,  name: '黏土球', css: '#9aa0ac' },
  { id: ITEM.BRICK_ITEM, name: '红砖',   css: '#a5523c' },
  { id: ITEM.BOOK,       name: '书',     css: '#6b4a26' },
  { id: ITEM.APPLE,      name: '苹果',   css: '#c83232' },
  { id: ITEM.SNOWBALL,   name: '雪球',   css: '#eef4f8' },
  { id: ITEM.ROTTEN_FLESH, name: '腐肉',   css: '#8a5a3a', food: 2 },
  { id: ITEM.BONE,         name: '骨头',   css: '#e8e0d0' },
  { id: ITEM.GUNPOWDER,    name: '火药',   css: '#5a5a5a' },
  { id: ITEM.STRING,       name: '线',     css: '#e8e8e8' },
  { id: ITEM.PORKCHOP,     name: '生猪排', css: '#f0a0a0', food: 3 },
  { id: ITEM.BEEF,         name: '生牛肉', css: '#c05050', food: 3 },
  { id: ITEM.MUTTON,       name: '生羊肉', css: '#d8a0a0', food: 2 },
  { id: ITEM.CHICKEN,      name: '生鸡肉', css: '#f0d0c0', food: 2 },
  { id: ITEM.LEATHER,      name: '皮革',   css: '#a06030' },
  { id: ITEM.FEATHER,      name: '羽毛',   css: '#f0f0f0' },
  { id: ITEM.QUARTZ,       name: '下界石英', css: '#e8e0d0' },
];
[
  ['wood', '木', '#8a6538'], ['stone', '石', '#8a9099'],
  ['iron', '铁', '#d8d8d8'], ['diamond', '钻石', '#57d9d9'],
].forEach(([tier, label, color]) => {
  const t = TIERS[tier];
  const key = tier.toUpperCase();
  ITEMS.push({ id: ITEM[key + '_PICKAXE'], name: label + '镐', css: color, tool: 'pickaxe', tier: t });
  ITEMS.push({ id: ITEM[key + '_AXE'],    name: label + '斧', css: color, tool: 'axe',     tier: t });
  ITEMS.push({ id: ITEM[key + '_SHOVEL'], name: label + '锹', css: color, tool: 'shovel',  tier: t });
});

const byItemId = new Map(ITEMS.map(i => [i.id, i]));
export function item(id) { return byItemId.get(id) || block(id); }
export function itemName(id) { const i = byItemId.get(id); if (i) return i.name; const b = byId.get(id); return b ? b.name : '未知'; }
