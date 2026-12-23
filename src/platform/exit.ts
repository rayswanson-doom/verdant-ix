type Maybe<T> = T | undefined;
interface Wrapped {
  Capacitor?: { Plugins?: { App?: { exitApp?: () => void } } };
  electronAPI?: { quit?: () => void };
  __TAURI__?: { process?: { exit?: (code?: number) => void }; window?: { getCurrentWindow?: () => { close: () => void } } };
}

/**
 * Desktop/mobile-appropriate exit.
 *  - Android (Capacitor / Cordova): exits the app.
 *  - Windows (Electron / Tauri): quits the app.
 *  - Plain browser: scripts can only close tabs they opened, so we try and report 'unsupported'
 *    so the UI can show a "safe to close" screen.
 */
export function exitGame(): 'exited' | 'unsupported' {
  const w = window as unknown as Wrapped;
  const cap: Maybe<() => void> = w.Capacitor?.Plugins?.App?.exitApp;
  if (cap) {
    cap();
    return 'exited';
  }
  const cordova = (navigator as unknown as { app?: { exitApp?: () => void } }).app?.exitApp;
  if (cordova) {
    cordova();
    return 'exited';
  }
  if (w.electronAPI?.quit) {
    w.electronAPI.quit();
    return 'exited';
  }
  if (w.__TAURI__?.window?.getCurrentWindow) {
    w.__TAURI__.window.getCurrentWindow().close();
    return 'exited';
  }
  window.close();
  return 'unsupported';
}
