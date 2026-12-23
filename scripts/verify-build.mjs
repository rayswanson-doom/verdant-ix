/**
 * Automated checks run before packaging (and in CI):
 *  typecheck -> unit tests -> vite build -> dist sanity -> packaging-config consistency.
 * `node scripts/verify-build.mjs [--skip-tests]`
 * Discipline modelled on https://github.com/instax-dutta/FactorYG (playwright.config.ts + build/test gates).
 * Release-checklist style after https://github.com/Maaack/Godot-Game-Template and https://github.com/tettethu/VibeGame
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

const skipTests = process.argv.includes('--skip-tests');
let failures = 0;
const ok = (m) => console.log(`  ok   ${m}`);
const bad = (m) => { failures++; console.error(`  FAIL ${m}`); };
const sh = (title, cmd, args) => {
  console.log(`\n# ${title}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  r.status === 0 ? ok(title) : bad(title);
  return r.status === 0;
};
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));

sh('typecheck', 'npx', ['tsc', '--noEmit']);
if (!skipTests) sh('unit tests', 'npm', ['run', 'test:unit']);
sh('vite build', 'npx', ['vite', 'build']);

console.log('\n# dist sanity');
if (!existsSync('dist/index.html')) bad('dist/index.html missing');
else {
  const html = readFileSync('dist/index.html', 'utf8');
  /(src|href)="\//.test(html) ? bad('absolute asset URLs in index.html (file:// / app webviews need relative; set vite base "./")') : ok('index.html uses relative URLs');
  /<script type="module"/.test(html) ? ok('module entry present') : bad('module entry missing');
}
for (const f of ['assets/atlas.json', 'assets/kaelen/walk_0.png', 'assets/raechal/state_0.png', 'assets/ruins/ruins_1.jpg', 'assets/ruins/ruins_7.jpg', 'assets/ruins/forest.jpg'])
  existsSync(`dist/${f}`) ? ok(f) : bad(`dist/${f} missing`);
const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(`${d}/${e.name}`) : statSync(`${d}/${e.name}`).size), 0);
if (existsSync('dist')) ok(`dist size ${(size('dist') / 1048576).toFixed(1)} MB`);

console.log('\n# packaging config consistency');
const pkg = json('package.json');
const tauri = json('src-tauri/tauri.conf.json');
tauri.build.frontendDist === '../dist' ? ok('tauri frontendDist -> dist') : bad('tauri frontendDist must be ../dist');
const w = tauri.app.windows[0];
Math.abs(w.width / w.height - 9 / 16) < 0.01 ? ok(`tauri window ${w.width}x${w.height} is 9:16`) : bad('tauri window is not 9:16');
tauri.app.withGlobalTauri ? ok('withGlobalTauri (Exit Game uses window.__TAURI__)') : bad('withGlobalTauri must be true for Exit Game');
tauri.version === pkg.version ? ok(`version ${pkg.version} matches`) : bad(`tauri.conf version ${tauri.version} != package.json ${pkg.version}`);
for (const i of tauri.bundle.icon) existsSync(`src-tauri/${i}`) ? 0 : bad(`icon missing: ${i}`);
existsSync('capacitor.config.ts') && /webDir:\s*'dist'/.test(readFileSync('capacitor.config.ts', 'utf8')) ? ok('capacitor webDir -> dist') : bad('capacitor webDir must be dist');
if (existsSync('android/app/src/main/AndroidManifest.xml'))
  /screenOrientation="portrait"/.test(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')) ? ok('android portrait lock') : bad('android portrait lock missing (npm run android:sync)');
else bad('android/ missing (npx cap add android)');
for (const dep of ['@capacitor/core', '@capacitor/app', '@capacitor/cli', '@capacitor/android'])
  /^\^?7\./.test(pkg.dependencies?.[dep] ?? pkg.devDependencies?.[dep] ?? '') ? ok(`${dep} pinned to v7`) : bad(`${dep} must stay on Capacitor 7 (Node 20+ toolchain)`);
for (const f of ['csharp/Verdant.Persistence/Catalog.g.cs', 'tests/fixtures/save_v3.json', 'tests/fixtures/save_v2.json'])
  existsSync(f) ? ok(f) : bad(`${f} missing (npm run gen:contract)`);
const ver = json('package.json').version;
console.log(`\n${failures ? `FAILED: ${failures} problem(s)` : `ALL CHECKS PASSED (v${ver})`}`);
process.exit(failures ? 1 : 0);
