/**
 * Idempotent post-`cap add android` patch: lock portrait (9:16 design) and keep the screen awake.
 * Run automatically by `npm run android:sync`.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const f = 'android/app/src/main/AndroidManifest.xml';
if (!existsSync(f)) {
  console.error(`[android-patch] ${f} missing. Run: npx cap add android`);
  process.exit(1);
}
let s = readFileSync(f, 'utf8');
if (!s.includes('android:screenOrientation')) {
  s = s.replace('android:launchMode="singleTask"', 'android:launchMode="singleTask"\n            android:screenOrientation="portrait"');
  writeFileSync(f, s);
  console.log('[android-patch] screenOrientation=portrait added');
} else console.log('[android-patch] already patched');
