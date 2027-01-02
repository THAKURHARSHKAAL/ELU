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

Open http://localhost:3000 and type any name. Tap Admin login at the bottom (or open /panel) for the admin side; the test admin is filled in. Buying is free in this test mode.
Open a second private window to be a second person.

For voice, download the LiveKit server for your computer from https://github.com/livekit/livekit/releases, set `LIVEKIT_BIN` to the program (or put it in `~/dev/tools/livekit/`), then:

```
npm run live
```

It starts the voice server and ELU together and prints the address to build ELU Test with (`VITE_SERVER_URL`), for phones on the same Wi-Fi. If Windows asks, allow both programs on private networks. A browser only allows the microphone on `localhost` or `https`, so on phones use the app.

`npm test` checks the money, room, store, pass and game rules.

## Go live

You need a server (2 GB is enough to start) and a domain. Point `example.com` and `voice.example.com` at the server, copy `.env.example` to `.env`, fill it in, check it with `npm run ready`, then `docker compose up -d --build`.

1. **Login.** In the Firebase console open Authentication and turn on Google, Facebook, Phone, Email/Password and Twitter (X). Add your domain to Authorized domains. Facebook needs an app from developers.facebook.com, X needs one from developer.x.com. SMS needs the paid Blaze plan; restrict SMS to the countries you serve, or strangers can run up your bill.
2. **Payments.** Create a Razorpay account and finish KYC. Start with the test keys. Add a webhook to `https://example.com/api/pay/razorpay-webhook` for `payment.captured`, `refund.processed` and `payment.dispute.created`, with the same secret as `RAZORPAY_WEBHOOK_SECRET`. Razorpay reviews your website before going live. Give it `/terms`, `/privacy`, `/refunds` and `/contact`; they are first drafts in `web/src/legal.jsx`, so have a lawyer read them. The contact page shows `CONTACT_EMAIL`, `COMPANY_NAME` and `COMPANY_ADDRESS`. Google Play also asks for `/delete-account`.
3. **Admin.** Put your Google email in `ADMIN_EMAILS`, then log in through Admin login at the bottom of the login page.
4. **Backups.** The server makes a copy every day in `/data/backups` and keeps the last 7. Copy that folder to another place too: it holds everyone's balance.

Gifts and packs are in `server/src/config.js`. Store items, VIP levels and the ELU Pass are in `server/src/catalog.js`. Money is in paise: `8900` is ₹89.

### Go live on AWS

`deploy/aws.yml` makes everything in the project's Region: one server, a separate disk for the data, a fixed address, a firewall and a private bucket. There is no SSH; use Systems Manager.

1. Create the CloudFormation stack `elu` from `deploy/aws.yml`. `Ami` is the value of the public parameter `/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id`. Use the same value on every later update.
2. Point the domain and `voice.` at the stack's `Ip`.
3. Save the filled-in `.env` as the SecureString parameter `/elu/env`.
4. `git archive --format=tar.gz -o elu.tgz HEAD`, and upload it to the stack's bucket as `release/elu.tgz`.
5. With Systems Manager Run Command, run on the server: `. /etc/elu.conf; export AWS_DEFAULT_REGION; aws s3 cp s3://$BUCKET/release/elu.tgz - | tar xzO deploy/update.sh | bash`. Steps 4 and 5 also update ELU later.

Every night the database copy goes to the bucket too, and stays 30 days. Deleting the stack keeps the bucket and a snapshot of the data disk.

## Money

| | How you get it | What it does | Turns into |
| --- | --- | --- | --- |
| Coins | Bought, or free: daily, tasks, games, invitations. Half of a gift's price goes to the person who gets it | Gifts, VIP, store items, Pass Plus, lucky boxes, extras in games | Nothing outside ELU |
| Free gifts | Treasure boxes, first purchase | Sent in rooms from the bag | Nothing: no coins, no levels |

Coins are the only currency, and they never turn back into money. So games must never take coins as an entry or a bet, and nothing with a random prize may be sold: people pay for coins, and India bans online money games. Entry is free, ELU pays small fixed prizes with a limit per day (`win`, `spin` and `arcadeDaily` in `server/src/config.js`), and extras never change a prize.

An older database is changed by itself on the first start: a diamond becomes 1 coin, 2 beans become 1, and 10 old play coins become 1. Cash-outs that were waiting go back as coins. Make a copy of the database first, and settle open cash-outs before you update.

**On the website** people pay with Razorpay. **In the Play Store app** they pay with Google Play. Both are checked by the server, each payment adds coins once, and a refund takes them back.

**Sellers:** Admin panel > People > a person > Make seller, then add Seller stock. The seller collects payment outside the app and sends coins by ELU ID. The Play Store app doesn't show sellers.

### Google Play payments

1. In the Play Console, under one-time products, make one for every pack in `server/src/config.js`: `coins_100`, `coins_520`, `coins_1080`, `coins_2800`, `coins_5800`, `coins_12500`, with the same rupee prices.
2. In Google Cloud turn on the Google Play Android Developer API, make a service account and a JSON key for it. In the Play Console under Users and permissions invite its email, with permission to view financial data and to manage orders.
3. Put the JSON key on one line in `PLAY_SERVICE_ACCOUNT`.
4. Add yourself as a license tester and buy from a test track before you publish: test cards cost nothing.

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

For Google Play add `VITE_PLAY_BUILD=1` to the build line. Coins are then sold through Google Play only, as Play requires for digital goods, and sellers are hidden.

The Play Store wants a signed bundle. Make a key once with `keytool -genkeypair -keystore elu.jks -alias elu -keyalg RSA -keysize 2048 -validity 10000`, and keep the file and its password safe, outside this folder. Put `ELU_KEY_FILE` (full path) and `ELU_KEY_PASSWORD` in `~/.gradle/gradle.properties`, then run `./gradlew bundleRelease`. The file is `app/build/outputs/bundle/release/app-release.aab`.

### Test APK

Needs no Firebase file. It installs next to the real app as "ELU Test", opens on the login page, and runs everything on the phone alone: any login makes a test account that stays on that phone. To test with a real server, add `VITE_SERVER_URL=http://192.168.1.5:3000` to the first line.

```
cd web
VITE_TEST_BUILD=1 npm run build
ELU_TEST=1 npx cap sync android
cd android && ./gradlew assembleDebug -PeluTest
```

Run `npx cap sync android` afterwards to go back to the normal app. For voice on a phone, start ELU with `LIVEKIT_URL=ws://<your computer's address>:7880`. Never publish the test APK.

## Admin side

It has its own login: **Admin login** at the bottom of the login page, or `/panel`. Only emails in `ADMIN_EMAILS` get in, with Google or a verified email and password; anyone else is turned away and no account is made. An admin who logs in there sees the admin side and nothing else, until they log out. The normal app has no door to it, not even for admins. The server checks the admin role on every request. People (search by name or ELU ID, VIP days, verified badge, pass, inventory, balances, suspend), Inventory (prices, on sale or not, and Add new for gifts, frames, entries, chat bubbles and room themes), Rooms, Posts, Families, Events, Sales, Reports, Agencies and Feedback (read and answer). Everything admins do is logged.

To leave it out of the app, build with `VITE_PANEL=0`; the server can keep serving it on the website. In the test app, which has no server, the admin login is filled in and manages that phone's own test data.

## Rankings and CP

`/top` has six leaderboards (room, send, receive, recharge, lucky boxes, games), each by day, week and month. Periods follow India time and weeks start on Monday (`server/src/periods.js`, `server/src/top.js`). People see places, never other people's numbers, and only their own. Locked rooms, gifts to yourself and free gifts don't count, and people who hide their SVIP level aren't on the recharge list. The games board counts games won, never coins spent.

`/cp` has the love journey (five steps), the couple ranking and the weekly rewards. The top three couples get fixed rewards when the week ends; the server closes the week by itself. Steps and rewards are in `CP` in `server/src/catalog.js`.

## Rooms: admins and gifts

The host taps someone and picks Make room admin (up to 10). Room admins can mute, take people off seats, remove guests, start PK and play music. Only the host can act on an admin.

A gift can go to one person, several, everyone on seats, everyone in the room, or yourself, 1 to 999 at a time. After sending, tapping the round button sends it again. A gift to yourself gives half back like any other, but doesn't count for rankings, levels or PK.

The room menu has the rest: lucky boxes, PK, the video hall, the Super Player wheel, music, sound effects, seats (5 to 15), seat styles, wallpapers, asking for a seat, the block list and more. The code is in `server/src/roomfun.js` and `web/src/room/`.

- **Lucky box**: the sender gives coins, the first people to open it share them, and openers never pay. What is left after two minutes goes back.
- **Super Player** is free and the prize is a crown for ten minutes.
- **Room rocket**: gifts of 2,000, 8,000 and 20,000 coins a day launch it, and everyone in the room gets an item for a day.
- **Video hall** plays YouTube through YouTube's own player, in step for everyone. Nothing is downloaded or copied.

## Me: levels, SVIP, badges, bag, tasks

- **Levels** (`server/src/ranks.js`): Wealth grows with coins gifted to others, Charm with coins received. Every ten levels bring something to wear, at 60, 70 and 80 a rare one.
- **SVIP 1 to 6**: from all coins someone ever bought, so it doesn't run out; a refund lowers it. People can hide it.
- **VIP 1 to 5**: bought for a number of days.
- **Special IDs**: short numbers in the store. They replace the 8-digit ID while they last.
- **Badges** (`medals.js`, `badges.js`) come by themselves. **Tasks** (`tasks.js`) pay 5 coins each (`TASK_COINS`); the lucky star is for the first 30 people a day.
- **First purchase gift** and the gift for invited people are in `server/src/config.js`.

Tasks no longer give treasure boxes; people can still open the ones they have. Don't sell them: a paid box with a random prize is a chance game.

## Agencies

People ask to open an agency under Me, and an admin approves it in the panel (Agencies). ELU pays the owner 10% on top of what the hosts earn from gifts, and 2% to the person who brought the agency (BD). Both rates are in `server/src/config.js`. Hosts keep everything they earn.

## Coins in games

Every game is free to enter. Winning against other people pays 10 coins, up to 50 a day; practice pays nothing. Solo games pay up to 30 a day, only for the part of a run played without extras. Fruit Spin has five free spins a day. Keep it that way: nothing people pay for may be staked or won.

Daily tasks, the lucky stars, the game of the day and the daily coins change by themselves at midnight in India. The lists are in `server/src/tasks.js`, and the daily coins in `server/src/config.js`.

## Photos and videos in Moments

Up to four photos or one video of at most 60 seconds (12 MB) a post; longer videos are refused, in the app and on the server, 300 MB a person. The app shrinks them first and removes the place they were taken. They are kept in the database (`media` table), so it grows with use; back it up with that in mind. Reported posts show their pictures in the admin panel.

## 3D pictures

The gifts and the characters ELU, Mimi, Sunny and Zed are our own Blender models, in `scripts/render3d/` (`pip install bpy pillow`). So are the 20 cartoon avatars (`avatars.py`), and the SVIP crests, treasure box and free gifts (`extras.py`); `avatars_export.py` makes their files. `gifts.py <this folder> fin 512 110 rose` renders one, `export.py` makes the app's files.

## ELU IDs

Everyone gets a random 8-digit ID like `#48207316`. IDs with letters from before become numbers once, when the server starts. The 7-digit numbers from before still work in search, invitations and seller transfers.

## Music and sounds

Every song and sound is made on the phone by `web/src/music.js` and `web/src/sfx.js`, so that music needs no files and no licences. People can also play a song from their phone in a room (MP3, M4A, AAC, OGG, WAV, FLAC up to 12 MB): it is sent to the server, every phone plays it from the same point, and it is deleted when the music changes or the room empties. They must have the right to share it; the terms say so, and a licence may be needed before this is open to the public in a big way. In a room, the host and the people on seats pick one of the 8 kinds in `server/src/music.js`, and everyone hears it at the same point. People can turn off app music and sounds in Settings.

## Languages

English, Hindi, Bengali, Urdu, Arabic, Portuguese, Indonesian, Spanish and French. ELU starts in the phone's language, suggests one when someone picks their country, and Settings has the full list. The words are in `web/src/i18n/`: line 10 of `hi.txt` translates line 10 of `en.txt`, so add lines to every file. Text that isn't listed there shows in English. The admin panel and legal pages are English only.
