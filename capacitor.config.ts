import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dvssystems.fugaextrema',
  appName: 'Fuga Extrema',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#1e293b',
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
