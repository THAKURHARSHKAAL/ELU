# Stranger Talk: from this folder to the Play Store

| Folder | What it is |
| --- | --- |
| `android/` | The app (Kotlin, Jetpack Compose, WebRTC). Open this folder in Android Studio. |
| `backend/` | Firebase: matching and safety (`functions/`), access rules (`firestore.rules`), public pages (`web/`). |

## 1. Try it on your computer (no accounts needed)

You need Node 22, Java 25 for the Firebase emulators, and Android Studio.

```sh
cd backend
npm install && (cd functions && npm install)
npm run emulators
```

Run the app from Android Studio on **two** Android emulators and tap "Continue with Google" on
both. Without a Firebase config the app signs in with a made-up account. Pick the same mode on both.
Matching and text work this way, but call audio usually can't connect between two emulators. Calls need step 2
and real phones.

## 2. Create the real backend

1. In the [Firebase console](https://console.firebase.google.com) create a project and upgrade it to the
   **Blaze** plan, which Cloud Functions require. It has a free allowance; set a budget alert.
2. **Authentication** → enable **Google**. **Firestore** → create a database.
3. **Project settings** → add an Android app with package name `com.strangertalk.app`. Add your SHA-1 and SHA-256
   fingerprints (`cd android && ./gradlew signingReport`), then save `google-services.json` to `android/app/`.
4. In Cloudflare, under **Realtime → TURN Server**, create a TURN key. Calls go through this relay so that
   strangers never see each other's IP address. Voice calls don't work without it.
5. Put your support email in place of `CONTACT_EMAIL` in `backend/web/*.html`, and read those pages:
   they are a draft of what you promise your users, not legal advice.
6. Deploy:

```sh
cd backend
npx firebase login
npx firebase use --add
npx firebase functions:secrets:set TURN_KEY_ID
npx firebase functions:secrets:set TURN_KEY_TOKEN
npm run deploy
```

## 3. Test on two real phones

Do this before publishing, ideally with one phone on Wi-Fi and one on mobile data: call, mute, speaker,
Bluetooth headset, locked screen, switching from Wi-Fi to mobile data during a call.

## 4. Build the release

Create a signing key once and **back it up**:

```sh
cd android
keytool -genkeypair -v -keystore stranger-talk.jks -alias stranger -keyalg RSA -keysize 2048 -validity 10000
```

Create `android/keystore.properties` (git ignores both files):

```
storeFile=stranger-talk.jks
storePassword=...
keyAlias=stranger
keyPassword=...
```

`./gradlew bundleRelease` writes `app/build/outputs/bundle/release/app-release.aab`. After the first upload,
copy the **app signing** SHA-1 and SHA-256 from Play Console into Firebase, or Google sign-in will fail for
people who install from Play.

## 5. Play Console

Google has extra rules for anonymous and random chat apps. Check the current text of
[Age-Restricted Content and Functionality](https://support.google.com/googleplay/android-developer/answer/17036597) and
[Child Safety Standards](https://support.google.com/googleplay/android-developer/answer/14747720).

- **Target audience:** 18 and over only, and turn on Play Console's option to block minors.
- **Child safety standards:** `https://YOUR_PROJECT.web.app/rules.html`, plus a named contact person.
- **Privacy policy:** `https://YOUR_PROJECT.web.app/privacy.html`
- **Account deletion:** `https://YOUR_PROJECT.web.app/delete-account.html`
- **Data safety:** email, name and user ID (sign-in), age, approximate location (country), messages, voice.
- **Foreground service, microphone:** "Keeps a voice call going when the user switches apps." Google asks for a short video.
- **App access:** reviewers need a way in and someone to talk to, so be online in the app during review.
- New personal developer accounts may have to run a closed test with real testers first; Play Console shows if so.

## 6. Running it

- **Read the reports.** They are in Firestore under `reports`, with the recent messages. Set `status` to `closed`
  when handled. Play requires you to act on them, child safety reports above all.
- **Suspend someone:** set `suspendedUntil` in `moderation/{reportedKey}`. Five different reporters
  in seven days suspend an account for a week automatically.
- Limits are constants at the top of `backend/functions/index.js`.

## Tests

```sh
cd backend && npm test                          # server and access rules
cd android && ./gradlew testDebugUnitTest       # screens; plus two app copies talking, if the emulators are running
```
