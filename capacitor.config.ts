/**
 * Capacitor config: wraps the Vite build (dist/) as an Android app.
 * Build/test discipline pattern: https://github.com/instax-dutta/FactorYG
 * Template-style one-command release flow: https://github.com/Maaack/Godot-Game-Template
 */
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.verdantix.game',
  appName: 'VERDANT-IX',
  webDir: 'dist',
  backgroundColor: '#05080c',
  android: { allowMixedContent: false },
};

export default config;
