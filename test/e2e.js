// E2E 冒烟测试：在浏览器内运行，通过 window.__blockcraft 驱动真实游戏模拟。
// 不依赖指针锁定（使用 __blockcraft.enableTest 引导测试态）。
// 由 agent 在 headless 浏览器中执行（Playwright browser_run_code_unsafe）或浏览器控制台手动运行。
// 返回 { passed, failed, total, results, failures }。
//
// 隔离原则：每个用例都调用 enableTest（默认 reset=true 全新主世界），互不依赖、互不污染。
// 注意：区块网格是流式生成的（stream() 每帧少量），raycastTarget 依赖已建网格的 InstancedMesh，
// 因此「挖掘/放置」类断言应在出生点已 mesh 的 3×3 范围内进行，不要先 teleport 到远处再挖。

export function runE2E(bc) {
  const results = [];
  const ok = (name, cond, d) => results.push({ name, ok: !!cond, detail: d || '' });

  // 0) 引导测试态（创造，全新主世界）
  const boot = bc.enableTest({ creative: true });
  ok('enableTest 引导成功', boot.ok === true && bc.dimension() === 'overworld', JSON.stringify(boot));

  // 1) 出生后脚下是实体方块（非空气）
  {
    const [x, y, z] = bc.playerPos();
    const below = bc.getBlock(Math.floor(x), Math.floor(y) - 1, Math.floor(z));
    ok('玩家脚下为实体方块', below !== 0, `below=${below}`);
  }

  // 2) 碰撞：自建平坦平台 + 2 格高墙，撞墙不穿墙（独立 case）
  {
    bc.enableTest({ creative: true });
    const [x, y, z] = bc.playerPos();
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) bc.setBlock(bx + dx, by - 1, bz + dz, 1);
    bc.teleport(bx + 0.5, by, bz + 0.5);
    const wallZ = bz + 3;
    for (let dx = -2; dx <= 2; dx++) { bc.setBlock(bx + dx, by, wallZ, 1); bc.setBlock(bx + dx, by + 1, wallZ, 1); }
    bc.aimAt(bx + 0.5, by + 1.6, bz + 10);
    bc.setKey('KeyW', true);
    bc.stepFrame(60);
    bc.setKey('KeyW', false);
    const pz = bc.playerPos()[2];
    ok('撞墙不穿墙（停在墙面）', pz <= (wallZ - 0.3) + 0.25, `z=${pz.toFixed(2)} 墙=${wallZ}`);
  }

  // 3) 挖掘：生存模式木镐挖正前方石头 → 变空气 + 掉落圆石（独立 case）
  {
    bc.enableTest({ creative: false });
    bc.give(1020, 1); // 木镐
    bc.setSelected(0);
    const [x, y, z] = bc.playerPos();
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    // 在正前方放一块可挖的石头，用体素 DDA 瞄准其中心（修复后应命中）
    const tx = bx, ty = by + 1, tz = bz - 3;
    bc.setBlock(tx, ty, tz, 1); // 石头
    bc.aimAt(tx + 0.5, ty + 0.5, tz + 0.5);
    const rc = bc.raycast();
    ok('raycast 命中待挖石头', rc && rc.kind === 'block' && rc.id === 1, `rc=${JSON.stringify(rc)}`);
    // 真实挖掘：左键按住，直到方块被挖掉
    bc.setMouseLeft(true);
    for (let i = 0; i < 600 && bc.getBlock(tx, ty, tz) !== 0; i++) bc.stepInteraction();
    bc.setMouseLeft(false);
    ok('挖掘后石头变空气', bc.getBlock(tx, ty, tz) === 0, `after=${bc.getBlock(tx, ty, tz)}`);
    bc.stepFrame(20);
    ok('挖掘产出圆石（掉落或已拾取）', bc.dropCount() > 0 || bc.count(4) > 0, `drops=${bc.dropCount()} cobble=${bc.count(4)}`);
  }

  // 4) 传送门：脚底放传送门 → 维度切换（独立 case）
  {
    bc.enableTest({ creative: true });
    const [x, y, z] = bc.playerPos();
    bc.setBlock(Math.floor(x), Math.floor(y), Math.floor(z), 90);
    bc.stepFrame(3);
    ok('传送门触发维度切换', bc.dimension() === 'nether', `dim=${bc.dimension()}`);
  }

  // 5) 生物：生成敌对生物（独立 case，回主世界）
  {
    bc.enableTest({ creative: true });
    const [x, y, z] = bc.playerPos();
    bc.spawnMob('zombie', x + 2, y, z);
    bc.stepFrame(15);
    const hs = bc.mobHealths();
    ok('生成僵尸', hs.some(h => h[0] === 'zombie'), JSON.stringify(hs));
  }

  // 6) 生存模式禁止飞行（审查 bug#2）
  {
    bc.enableTest({ creative: false });
    const [x, y] = bc.playerPos();
    // 按住 Space 一段时间，生存模式只应跳跃、不应持续上升飞行
    bc.setKey('Space', true);
    bc.stepFrame(30);
    bc.setKey('Space', false);
    const y1 = bc.playerPos()[1];
    ok('生存模式不可飞行（不持续上升）', y1 - y < 5, `y0=${y} y1=${y1.toFixed(2)}`);
  }

  // 7) 创造模式免疫伤害（审查 bug#3）
  {
    bc.enableTest({ creative: true });
    const [x, y, z] = bc.playerPos();
    bc.spawnMob('zombie', x + 1.5, y, z);
    bc.setDayTime(0.8); // 夜晚，敌对会攻击
    bc.stepFrame(120);
    ok('创造模式不受伤', bc.health() >= 20, `health=${bc.health()}`);
  }

  // 8) 恶魂隔墙不攻击（审查 bug#4）
  {
    bc.enableTest({ creative: false });
    const [x, y, z] = bc.playerPos();
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    bc.spawnMob('ghast', bx + 3, by + 6, bz);
    for (let dy = 0; dy < 7; dy++) bc.setBlock(bx + 1, by + dy, bz, 1); // 7 格高墙，覆盖恶魂飞行高度
    bc.setDayTime(0.8);
    bc.stepFrame(150);
    ok('恶魂隔墙不造成伤害（不穿墙/火球被墙挡）', bc.health() >= 20, `health=${bc.health()}`);
  }

  // 9) 创造开启飞行后切回生存，飞行状态被清除（审查 bug：切模式残留飞行）
  {
    bc.enableTest({ creative: true });
    bc.setFlying(true);
    ok('创造模式可开启飞行', bc.flyingState() === true);
    bc.setGameMode('survival');
    ok('切回生存后飞行状态被清除', bc.flyingState() === false, `flying=${bc.flyingState()}`);
  }

  // 10) 统一输入释放清空鼠标/键盘/挖掘（审查 bug：指针锁丢失残留状态）
  {
    bc.enableTest({ creative: false });
    bc.setMouseLeft(true);
    bc.setKey('KeyW', true);
    ok('输入已按下', bc.mouseLeftState() === true && bc.keysState().includes('KeyW'));
    bc.releaseAll();
    ok('releaseAll 清空鼠标', bc.mouseLeftState() === false);
    ok('releaseAll 清空键盘', !bc.keysState().includes('KeyW'), `keys=${JSON.stringify(bc.keysState())}`);
  }

  // 11) 物种碰撞箱差异化（鸡小、恶魂大，均被正确记录；审查 bug：全生物 0.7×1.8）
  {
    bc.enableTest({ creative: true });
    const [x, y, z] = bc.playerPos();
    bc.spawnMob('chicken', x + 2, y + 1, z);
    bc.spawnMob('ghast', x + 4, y + 6, z);
    bc.spawnMob('enderman', x + 6, y + 1, z);
    bc.stepFrame(5);
    const info = bc.mobInfo();
    const byType = Object.fromEntries(info.map(m => [m.type, m]));
    ok('鸡碰撞箱矮小（h≈0.7）', byType['chicken'] && Math.abs(byType['chicken'].h - 0.7) < 0.01, JSON.stringify(byType['chicken']));
    ok('恶魂碰撞箱庞大（h≈4.0）', byType['ghast'] && Math.abs(byType['ghast'].h - 4.0) < 0.01, JSON.stringify(byType['ghast']));
    ok('末影人碰撞箱高（h≈2.9）', byType['enderman'] && Math.abs(byType['enderman'].h - 2.9) < 0.01, JSON.stringify(byType['enderman']));
    // 碰撞箱差异化（鸡 ≠ 恶魂）
    ok('不同物种碰撞箱不等（鸡 vs 恶魂）', byType['chicken'] && byType['ghast'] && byType['chicken'].h !== byType['ghast'].h);
  }

  const passed = results.filter(r => r.ok).length;
  const failed = results.filter(r => !r.ok);
  return { passed, failed: failed.length, total: results.length, results, failures: failed };
}
