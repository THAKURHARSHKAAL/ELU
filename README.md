# ELU

Voice rooms, games, chat and a gift economy. One server, one app that runs in the browser and as an Android app.

| Folder | What it is |
| --- | --- |
| `server/` | Node server: login, rooms, wallet, games, admin. SQLite database |
| `web/` | The app (React) |
| `web/android/` | Android app `com.elu.app`, wraps `web/` |
| `com/`, `res/` | The first Kotlin upload. Incomplete, not used by the new app, kept for reference |

## Try it on your computer

Needs Node 22.14 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000 and type any name. Type `admin` to get the admin screens. Buying is free in this test mode.
Open a second private window to be a second person.

For voice, run a LiveKit test server too, then start ELU with its test keys:

```
docker run --rm -p 7880:7880 -p 7881:7881 -p 7882:7882/udp livekit/livekit-server:v1.9.11 --dev --bind 0.0.0.0
LIVEKIT_URL=ws://localhost:7880 LIVEKIT_API_KEY=devkey LIVEKIT_API_SECRET=secret npm run dev
```

`npm test` checks the money, room and game rules.

## Go live

You need a server (2 GB is enough to start) and a domain. Point `example.com` and `voice.example.com` at the server, copy `.env.example` to `.env`, fill it in, then `docker compose up -d --build`.

1. **Login.** In the Firebase console open Authentication and turn on Google, Facebook, Phone, Email/Password and Twitter (X). Add your domain to Authorized domains. Facebook needs an app from developers.facebook.com, X needs one from developer.x.com. SMS needs the paid Blaze plan; restrict SMS to the countries you serve, or strangers can run up your bill.
2. **Payments.** Create a Razorpay account and finish KYC. Start with the test keys. Add a webhook to `https://example.com/api/pay/razorpay-webhook` for `payment.captured`, `refund.processed` and `payment.dispute.created`, with the same secret as `RAZORPAY_WEBHOOK_SECRET`. Razorpay reviews your website before going live and expects terms, privacy, refund and contact pages, which you still need to add.
3. **Admin.** Put your Google email in `ADMIN_EMAILS` and log in.
4. **Backups.** Copy the `elu-data` volume every day. It holds everyone's balance.

Prices, gifts, packs and cash-out rates are all in `server/src/config.js`. Money is in paise: `8900` is ₹89.

## Money

| | How you get it | What it does | Turns into |
| --- | --- | --- | --- |
| Diamonds | Bought by card or from a seller | Gifts, VIP, avatar rings | Beans for the person you gift |
| Beans | Received gifts (half the diamond price) | Cash out or swap to diamonds | Money, after an admin pays it |
| Coins | Free, daily | Game entry, Lucky Spin | Nothing, ever |

Coins stay separate on purpose. If bought tokens could be staked in games and winnings cashed out, that is gambling and is illegal or licensed in many countries. Don't connect them without a lawyer.

**Sellers:** Admin > Users > Manage > Make seller, then add Seller stock. The seller collects payment outside the app and sends diamonds by ELU ID. Payouts are also paid by hand: Admin > Payouts shows the details, and Mark as paid closes the request.

## Android app

1. In Firebase add an Android app `com.elu.app` with your signing key's SHA-1, and save `google-services.json` in `web/android/app/`. The app will not start without it.
2. For Facebook add `FACEBOOK_APP_ID` and `FACEBOOK_CLIENT_TOKEN` to `~/.gradle/gradle.properties`.
3. Build:

```
cd web
VITE_SERVER_URL=https://example.com npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

For Google Play add `VITE_PLAY_BUILD=1` to the build line. It hides card payments and sellers, because Play requires Google Play Billing for digital goods. Play Billing itself is not built yet.

### Test APK

Needs no Firebase file. It installs next to the real app as "ELU Test" and can run a demo on the phone alone, or connect to a server you type in, such as `192.168.1.5:3000` on the same Wi-Fi.

```
cd web
VITE_TEST_BUILD=1 npm run build
ELU_TEST=1 npx cap sync android
cd android && ./gradlew assembleDebug -PeluTest
```

Run `npx cap sync android` afterwards to go back to the normal app. For voice on a phone, start ELU with `LIVEKIT_URL=ws://<your computer's address>:7880`. Never publish the test APK.
