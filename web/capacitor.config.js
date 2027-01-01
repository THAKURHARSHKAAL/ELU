// ELU_TEST=1 makes the test APK: no Firebase needed, and it may talk to a plain http server on your Wi-Fi.
const test = process.env.ELU_TEST === '1';

const config = {
  appId: 'com.elu.app',
  appName: 'ELU',
  webDir: test ? 'dist-test' : 'dist',
  android: { backgroundColor: '#F3FAF9' },
  plugins: { SystemBars: { hidden: true }, FirebaseAuthentication: { providers: ['google.com', 'facebook.com', 'twitter.com', 'phone'] } },
  ...(test && { includePlugins: ['@capacitor/app'], server: { androidScheme: 'http', cleartext: true } }),
};

// The Capacitor tool loads this file with require()
export { config as 'module.exports' };
