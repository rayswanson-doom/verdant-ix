/**
 * Prerequisite check for the two packaging targets. `node scripts/doctor.mjs [windows|android|all]`
 * Exit code 1 only for tools needed by the requested target.
 * Build/test discipline: https://github.com/instax-dutta/FactorYG
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const target = process.argv[2] ?? 'all';
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32' });
  return r.status === 0 ? (r.stdout || r.stderr).trim().split('\n')[0] : null;
};
const javaVersion = () => {
  const r = spawnSync('java', ['-version'], { encoding: 'utf8', shell: process.platform === 'win32' });
  return r.status === 0 ? (`${r.stderr}${r.stdout}`.split('\n').find((l) => /version/.test(l) && !/JAVA_TOOL_OPTIONS/.test(l)) ?? null) : null;
};
const checks = [
  { t: 'all', name: 'Node >= 20', ok: Number(process.versions.node.split('.')[0]) >= 20, info: process.version },
  { t: 'windows', name: 'Rust (rustc)', info: run('rustc', ['--version']), hint: 'https://rustup.rs' },
  { t: 'windows', name: 'Cargo', info: run('cargo', ['--version']), hint: 'https://rustup.rs' },
  { t: 'windows', name: 'WebView2 / MSVC build tools', ok: process.platform !== 'win32' ? 'skip' : true, info: process.platform === 'win32' ? 'Install "Desktop development with C++" in VS Build Tools if linking fails' : 'not on Windows (build the .exe on Windows or in CI)' },
  { t: 'android', name: 'Java 17+', info: javaVersion(), hint: 'Install JDK 17 (Android Studio bundles one)' },
  { t: 'android', name: 'ANDROID_HOME / ANDROID_SDK_ROOT', ok: !!(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT) && existsSync(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT), info: process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || 'unset', hint: 'Install Android Studio, then set ANDROID_HOME to the SDK path' },
];
let fail = false;
for (const c of checks) {
  if (c.t !== 'all' && target !== 'all' && c.t !== target) continue;
  const ok = c.ok === 'skip' ? 'skip' : c.ok ?? !!c.info;
  const mark = ok === 'skip' ? '-' : ok ? 'OK ' : 'MISSING';
  console.log(`[${mark}] ${c.name}${c.info ? `  ${c.info}` : ''}${ok === false && c.hint ? `  -> ${c.hint}` : ''}`);
  if (ok === false) fail = true;
}
process.exit(fail ? 1 : 0);
