# Influencer Hub

Creators make a profile, connect Instagram or Facebook, and get ranked near home, in their country and in the world. There is also a Reddit-style feed and live chat.

## Try it

Needs Node 22.13 or newer.

```
npm install
npm run demo
```

Open http://localhost:3000 and log in with `demo@demo.example` / `demo1234`. The creators are made up. Demo data lives in `data/demo.db`; delete that file to start fresh.

`npm test` runs the server tests.

## Run it for real

1. `cp .env.example .env`, then set `BASE_URL`, `APP_SECRET` and `ADMIN_HANDLES`. Sign up with your admin handle before anyone else can take it.
2. Add keys for each platform. A Connect button appears once that platform has both keys.
3. `npm start`, behind HTTPS. Keep the `data/` folder on a permanent disk and back it up.

| Platform | Where to get keys | Permission to request | Redirect address |
| --- | --- | --- | --- |
| Instagram | developers.facebook.com, "Instagram API with Instagram login" | `instagram_business_basic` | `BASE_URL/connect/instagram/callback` |
| Facebook | developers.facebook.com, "Facebook Login" | `pages_show_list`, `pages_read_engagement` | `BASE_URL/connect/facebook/callback` |

Until Meta reviews the app, only test users you add in its console can connect. Meta asks for a privacy policy page, which you need to write.

Platform limits:

- Instagram shares counts only for Creator and Business accounts.
- Facebook shares counts only for Pages. If someone allows several, the most followed one is used.

## Android app

Needs JDK 17+, the Android SDK (platform 36) and `npm install` done first. From `android/`:

```
./gradlew assembleDebug                                      # demo that runs on the phone, no server
./gradlew assembleDebug -PhubUrl=https://hub.example.com     # app for the live site
```

The APK lands in `android/app/build/outputs/apk/debug/`. The demo packs the real server code into the app with made-up creators; nothing is shared between phones.

For Google Play, build `bundleRelease` with your own signing key and keep that key safe: updates must use the same one. Raise `versionCode` for every upload.

Instagram and Facebook logins open in the phone's browser and return through `influencerhub://linked`.

## How ranking works

- **Followers** is the count from the platform. **Reactions** is likes plus comments on the latest 25 posts.
- **Near me** counts creators whose city is within 25, 100 or 500 km of yours. Only the city is stored, never a GPS position.
- Numbers refresh twice a day. An account that cannot be refreshed for 30 days leaves the leaderboard.
- Numbers can be typed in by hand only in demo mode.

## Code

- `server/app.js`: all routes. `providers.js`: Instagram and Facebook. `db.js`: tables (SQLite).
- `android/`: the Android app. `demo/` holds the small stand-ins that let the server code run on a phone.
- `public/`: the web app, plain JavaScript with no build step.

Chat and rate limits live in memory, so run one server process.

Not built yet: email verification, password reset, photo uploads, blocking users, notifications.
