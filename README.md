# 方块世界（BlockCraft）

浏览器内运行的第一人称体素沙盒游戏，灵感来自经典方块建造玩法。支持无限程序化世界、方块挖掘与放置、昼夜循环、创意飞行、生存/合成/熔炼/建筑、下界维度与本地存档。

## 启动

因使用 ES 模块与 CDN，请用任意静态文件服务器打开（推荐 VS Code 的 **Live Server**）：

```bash
# 以本目录为根，起一个静态服务器后访问 index.html
node tools/dev-server.mjs     # 零依赖内置服务器，默认 http://127.0.0.1:4173
```

> 直接双击 `index.html` 时，部分浏览器会因 `file://` 下的模块限制而无法加载，建议使用本地服务器。

## 操作

| 按键 | 功能 |
| --- | --- |
| `WASD` | 移动 |
| 鼠标 | 环顾 |
| `空格` | 跳跃（双击切换飞行） |
| `Ctrl` | 疾跑 |
| `Shift` | 潜行（边缘防掉落；飞行时下降） |
| `Q` | 丢弃手中 1 个物品 |
| `F` | 切换飞行 |
| 左键 | 挖掘方块 / 攻击生物 |
| 右键 | 放置方块 / 交互（门/箱子/床/工作台/熔炉） |
| `1`–`9` | 选择快捷栏 |
| `E` | 物品栏（生存）/ 方块库（创造） |
| `ESC` | 暂停菜单（继续 / 保存 / 读档 / 新建世界 / 切换模式） |

## 测试与自动化验证

项目有三层验证闭环，均可自行运行，无需人工试玩：

```bash
node test/run.js      # 1) 单元测试：纯逻辑模块（碰撞/挖掘/合成/生存/地形等）
node tools/dev-server.mjs   # 2) 起本地服务器，供 E2E 使用
```

```text
test/e2e.js           # 3) E2E 冒烟测试：通过 window.__blockcraft 驱动真实游戏
```

### E2E 自测说明

`test/e2e.js` 导出的 `runE2E(bc)` 在**浏览器内**运行，通过游戏暴露的 `window.__blockcraft` 调试钩子驱动真实模拟，不依赖指针锁定：

- `__blockcraft.enableTest({creative:true})` 引导测试态（无需鼠标捕获即可跑物理/交互）
- 断言覆盖：出生落地、撞墙不穿墙、挖掘掉落、传送门维度切换、生物生成等

运行方式（任选其一）：

1. **通过 agent 的 Playwright MCP**：`browser_navigate` 到游戏后，用 `browser_run_code_unsafe` 执行 `runE2E(window.__blockcraft)`。
2. **手动**：浏览器打开游戏，控制台粘贴 `import('test/e2e.js').then(m => m.runE2E(window.__blockcraft))`。

> 注意：区块网格是流式生成的（`stream()` 每帧少量），`raycast` 依赖已建网格的 `InstancedMesh`，因此挖掘/放置类断言应在出生点已 mesh 的 3×3 范围内进行，不要先 `teleport` 到远处再挖掘。

## 技术说明

- Three.js（CDN）渲染，无构建步骤。
- 地形用值噪声 fBm 程序化生成，同一种子可复现；主世界与下界双维度。
- 方块纹理用 Canvas 程序化绘制。
- 音效用 WebAudio 程序化生成。
- 存档存于 `localStorage`（种子 + 编辑差异集）。
- 架构分离：纯逻辑模块（无 THREE 依赖，可 `node` 单测）与渲染耦合模块分开；碰撞/AABB/移动收敛于 `physics.js` 单一事实来源。

## 文件结构

```
index.html  game.js  world.js  terrain.js  registry.js  physics.js  textures.js  noise.js
audio.js  mobs.js  drops.js  particles.js  style.css
inventory.js  survival.js  crafting.js  smelting.js  advancements.js  loot.js  soundmap.js
test/  （run.js + 各纯逻辑单测 + e2e.js）
tools/dev-server.mjs
```
