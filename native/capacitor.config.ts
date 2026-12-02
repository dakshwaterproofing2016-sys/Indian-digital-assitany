// Capacitor native wrapper configuration (install @capacitor/cli when building native APK/IPA in /native)
const config = {
  appId: 'ai.india.assistant',
  appName: 'INDIA AI',
  webDir: '../dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    path: 'android',
  },
  ios: {
    path: 'ios',
  },
};

export default config;
