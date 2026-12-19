# What's The Move — native shell

A [Capacitor](https://capacitorjs.com) wrapper that ships the existing web app
as a real iOS/Android application.

## How it works

WhatsTheMove is a server-rendered Flask app, so this shell **does not bundle the
UI**. It points a native WebView at a running server, which means:

- the web app is untouched and your friends can still just browse to it;
- one deployment serves both the browser and the phone app;
- shipping a fix needs no app-store release, only a deploy.

What the native layer actually adds, over and above a browser tab:

| Capability | Where |
|---|---|
| OS location permission for "Rooms near you" | shims `navigator.geolocation` |
| Native share sheet for the room code | adds a Share button in the lobby |
| Haptics on reorder, vote and submit | ranking + avatar screens |
| Android hardware back button | navigates history, exits at the root |
| Splash screen held until the first page loads | all |
| Branded offline screen instead of a WebView error | all |
| Safe-area insets around notch / home indicator | all |

All of that lives in [`../static/js/native.js`](../static/js/native.js), behind a
single `Capacitor.isNativePlatform()` check, plus a `html.native` block in
`../static/css/style.css`. **Both are inert in a browser.**

## Prerequisites

Neither toolchain is installed on this machine yet.

- **Android** — [Android Studio](https://developer.android.com/studio) (includes
  the SDK). Java 21 is already present.
- **iOS** — Xcode from the Mac App Store (~15 GB). Command Line Tools alone are
  not enough. Capacitor 9 uses Swift Package Manager, so CocoaPods is *not*
  needed.

## Pointing it at a server

The target URL is baked in at sync time from `WTM_SERVER_URL`:

```bash
WTM_SERVER_URL=https://your-app.onrender.com npm run sync
```

Defaults to `http://localhost:5050` (the Flask dev server) when unset.

> `localhost` inside the app means **the phone itself**, not your Mac. For
> on-device testing use your Mac's LAN address, e.g.
> `WTM_SERVER_URL=http://192.168.2.50:5050`. On the Android emulator the host is
> reachable at `http://10.0.2.2:5050`.

Plain `http://` automatically enables cleartext traffic for development; an
`https://` URL does not. Ship an `https://` URL.

## Running it

```bash
npm install
WTM_SERVER_URL=https://your-app.onrender.com npm run sync
npm run open:android   # or: npm run open:ios
```

Then press Run in Android Studio / Xcode. `npm run sync` must be re-run whenever
`capacitor.config.ts`, the plugin list or `WTM_SERVER_URL` changes — it is *not*
needed for ordinary web changes, since those come from the server.

## Regenerating icons

Icons and splash screens are derived from vector definitions, so there is no
binary to hand-edit:

```bash
cd scripts && node generate-assets.mjs && cd ..
npx capacitor-assets generate
```

## Before submitting to a store

1. **Change `appId`** in `capacitor.config.ts` from the placeholder
   `com.whatsthemove.app` to a reverse-DNS id you own, then re-run
   `npx cap sync`.
2. **Apple Guideline 4.2 (minimum functionality).** Apple rejects apps that are
   only a website in a wrapper. The native capabilities listed above exist
   partly to answer that, but it remains the main risk for the iOS build. Google
   Play is considerably more permissive.
3. Apple Developer Program is $99/yr; Google Play is a one-off $25.
4. Set a real version in `android/app/build.gradle` and the Xcode target.
