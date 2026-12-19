import type { CapacitorConfig } from '@capacitor/cli';

/**
 * WhatsTheMove ships as a server-rendered Flask app, so the native shell does
 * not bundle the UI — it points a native WebView at the running server. The web
 * app stays exactly as it is and one deployment serves both the browser and the
 * phone app.
 *
 * Set the target with WTM_SERVER_URL before `npx cap sync`, e.g.
 *   WTM_SERVER_URL=https://your-app.onrender.com npm run sync
 *
 * Defaults to the local dev server. Note that "localhost" means the phone
 * itself, so for on-device testing use your Mac's LAN IP (e.g.
 * http://192.168.2.50:5050); on the Android emulator use http://10.0.2.2:5050.
 */
const serverUrl = process.env.WTM_SERVER_URL || 'http://localhost:5050';
const isHttp = serverUrl.startsWith('http://');

if (isHttp) {
  console.warn(
    `[wtm] capacitor.config: serving over plain HTTP (${serverUrl}). ` +
    'Cleartext is enabled for local development only — ship a https:// URL.'
  );
}

const config: CapacitorConfig = {
  // Change this to a reverse-DNS id you own before any store submission.
  appId: 'com.whatsthemove.app',
  appName: "What's The Move",

  // Only the offline fallback page lives here; the real UI comes from the server.
  webDir: 'www',

  server: {
    url: serverUrl,
    // Required for http:// during development; ignored for https://.
    cleartext: isHttp,
    androidScheme: 'https',
    // Shown from the local bundle when the server can't be reached, instead of
    // the WebView's raw "page could not be loaded" error.
    errorPath: 'offline.html',
  },

  ios: {
    // The web app paints its own background; stop the WebView flashing white.
    backgroundColor: '#F4F6F8',
    contentInset: 'never',
  },

  android: {
    backgroundColor: '#F4F6F8',
  },

  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: false, // native.js hides it once the page is actually up
      backgroundColor: '#F4F6F8',
      showSpinner: false,
    },
  },
};

export default config;
