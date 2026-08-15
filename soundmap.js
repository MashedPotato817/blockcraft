// 方块材质 → 音效类别（纯逻辑，可单元测试）。

import { B } from './registry.js';

export function blockSoundCategory(id) {
  if (id === B.GLASS) return 'glass';
  if (id === B.LEAVES) return 'leaves';
  if (id === B.GRASS) return 'grass';
  if (id === B.SNOW) return 'snow';
  if (id === B.DIRT || id === B.CLAY) return 'dirt';
  if (id === B.SAND || id === B.GRAVEL) return 'sand';
  if (id === B.LOG || id === B.PLANKS || id === B.BOOKSHELF || id === B.CRAFTING_TABLE ||
      id === B.CHEST || id === B.BED || id === B.DOOR || id === B.DOOR_OPEN || id === B.FENCE ||
      id === B.TRAPDOOR || id === B.TRAPDOOR_OPEN) {
    return 'wood';
  }
  return 'stone';
}
