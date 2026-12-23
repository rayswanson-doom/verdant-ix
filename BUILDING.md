# Building VERDANT-IX for Windows (.exe) and Android (.apk)

## No Node.js (or anything else) needed on your computer

All checking, testing and packaging runs on GitHub Actions (`.github/workflows/build.yml`). You only download results.

1. Put the project in a GitHub repository (upload the zip contents, or `git push`).
2. Open the repo -> **Actions** -> **build** -> **Run workflow** (it also runs on every push to `main`).
3. When the run finishes, open it and download from **Artifacts**:
   - `verdant-ix-windows-installer`: the setup `.exe` (NSIS) and a portable `verdant-ix.exe`. Run the setup on Windows 10/11.
   - `verdant-ix-android-debug`: a `.apk` you can install on an Android phone (allow "install unknown apps" for your browser/files app).
   - `verdant-ix-android-release`: release `.apk`. It is **unsigned** unless you add the repo secrets `ANDROID_KEYSTORE_B64` (base64 of your keystore), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; then `app-release-signed.apk` is produced. Never commit a keystore.
   - `verdant-ix-web`: the static site build. `verdant-ix-test-reports` / `verdant-ix-dotnet-results`: test output.
4. Push a tag like `v0.2.0` and the installers are also attached to a GitHub Release.

What CI runs, in order: typecheck, unit tests, Vite build, packaging consistency checks (Capacitor pinned to 7, portrait lock,
9:16 window), a TS -> C# contract drift check, browser tests (desktop 9:16 + Pixel 7, WebGL), `dotnet test` for the C# persistence
library, then the Windows and Android builds.

Android WebView note: many WebViews expose `navigator.gpu` but have no usable adapter. The game probes `requestAdapter()`
(2.5 s timeout) and uses the plain WebGL renderer when it is missing, null, slow or throws; the Settings screen shows which
backend is active.

The rest of this file describes building locally, which you do **not** need to do.

Both targets wrap the same Vite build (`dist/`). The game picks WebGPU when the WebView supports it and
falls back to WebGL automatically (WebView2 on Windows normally has WebGPU; many Android WebViews do not,
so expect the WebGL path there).

Patterns: gate-then-package build/test discipline from https://github.com/instax-dutta/FactorYG,
release-checklist style from https://github.com/Maaack/Godot-Game-Template and https://github.com/tettethu/VibeGame.

## One-time setup

| Target | You need |
|---|---|
| Both | Node 20+, `npm ci` |
| Windows `.exe` | Windows 10/11, Rust (https://rustup.rs), VS Build Tools "Desktop development with C++", WebView2 (preinstalled on Win 11) |
| Android `.apk` | JDK 17+, Android Studio (SDK + platform 34+), `ANDROID_HOME` set |

Check with `npm run doctor` (or `node scripts/doctor.mjs windows|android`).

## Commands

```
npm run verify            # typecheck + unit tests + vite build + dist and config consistency checks
npm run build:windows     # doctor -> verify -> tauri build   => src-tauri/target/release/bundle/nsis/VERDANT-IX_0.1.0_x64-setup.exe
npm run build:android     # doctor -> verify -> cap sync -> portrait patch -> gradle assembleDebug
                          #   => android/app/build/outputs/apk/debug/app-debug.apk
npm run build:android:release   # unsigned release APK (sign it, see below)
npm run android:open      # open the project in Android Studio
npm run tauri dev         # desktop dev window with hot reload
```

The Windows `.exe` must be built on Windows (or the `windows-latest` CI job); Tauri does not cross-compile it from Linux/macOS.

## CI

`.github/workflows/build.yml` runs `verify`, then builds both artifacts and uploads them. No secrets are needed for debug builds.

## Release signing (Android)

Create a keystore once (`keytool -genkey -v -keystore verdant.jks -keyalg RSA -keysize 2048 -validity 10000 -alias verdant`),
keep it out of git (`*.jks` is ignored), and sign with `apksigner` or a Gradle signing config. Windows code signing is optional; unsigned
installers show a SmartScreen warning.

## Release checklist

1. `npm run verify` passes.
2. Bump `version` in `package.json` **and** `src-tauri/tauri.conf.json` (verify fails if they differ), and `versionName` in `android/app/build.gradle`.
3. If `GAME_CONFIG.save.version` changed, add a `MIGRATIONS` entry in `src/save/saveManager.ts`.
4. Install the `.exe` on a clean Windows machine: menu opens, 9:16 window letterboxes when resized, New Game plays the intro, Exit Game closes the window.
5. Install the `.apk` on an Android phone: portrait locked, tap/long-press/swipe work, Exit Game closes the app, kill+relaunch keeps the save.
6. Renderer: Settings shows the active backend; force WebGL and confirm the game still renders.

## What is configured

- `src-tauri/` Tauri 2 shell (540x960 window, NSIS installer, `withGlobalTauri` + `core:window:allow-close` so `src/platform/exit.ts` can quit).
- `capacitor.config.ts` + `android/` Capacitor 7 project (Node 20+; Capacitor 9 CLI needs Node 24); `scripts/android-patch.mjs` locks portrait after every sync.
- `scripts/doctor.mjs` prerequisites, `scripts/verify-build.mjs` automated gates.

## Verified in the authoring sandbox vs. not

Verified: typecheck, unit tests, vite build, all `verify` config checks, `cap add android` + manifest patch, `cargo fetch` for the Tauri crate graph.
Not verified (no Windows host, no Android SDK, and Gradle/Android hosts are blocked by the sandbox network): the actual `tauri build` and `gradlew assembleDebug`.
Run them locally or via CI and treat the first run as the real test.
