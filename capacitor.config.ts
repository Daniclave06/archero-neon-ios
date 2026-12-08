import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.neonpulse.archero',
  appName: 'Neon Pulse: Archero',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#05070e',
    preferredContentMode: 'mobile',
    scrollEnabled: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
    },
  },
};

export default config;
