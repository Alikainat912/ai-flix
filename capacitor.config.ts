import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.aiflix.streaming',
  appName: 'AI FLIX',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
