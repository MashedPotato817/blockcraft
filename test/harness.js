// 轻量单进程测试 harness：沙箱禁止 spawn，故不用 node:test 的多进程运行器。
let passed = 0, failed = 0;

export function section(name) { console.log('\n' + name); }

export function check(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.error('  ✗ ' + name + '\n    ' + e.message); }
}

export function finish() {
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
