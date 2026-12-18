# MinyMask — Android & iOS app (MMAPK)

This is the React Native (Expo SDK 58 + Expo Router) app for MinyMask. It uses the same backend as the website
(`https://backend-minymask.onrender.com`), and its screens follow the website's phone layout.

## Run it on your phone (development)

```bash
npm install
npx expo start          # scan the QR code with the Expo Go app (Android) or the Camera app (iOS)
```

To use a backend running on your Mac, create `.env.local` (gitignored) with your Mac's Wi-Fi IP:

```
EXPO_PUBLIC_API_URL=http://192.168.x.x:4000
```

Checks: `npx tsc --noEmit` · `npx expo lint` · `npx expo-doctor`

## Build for the stores (EAS cloud: no Android Studio or Xcode needed)

1. Create a free account at https://expo.dev, then run `npx eas-cli@latest login`.
2. Link the project once: `npx eas-cli@latest init`. This adds `extra.eas.projectId` to `app.json`.
3. Build:
   - **APK for testing** (install directly on a phone): `npm run build:apk`
   - **AAB for Google Play**: `npm run build:aab`
   - **iOS**: see [iPhone](#iphone)

   EAS creates and stores the Android signing key for you. Keep the same Expo account for all builds. Every Play
   Store update must be signed with the same key.

## Publish on Google Play

The `production` profile is the store version. Its channel (`production`) tells the app it came from a store
(`src/lib/store.ts`): no payment screens and no "new version" prompt, because Google updates it. The `preview` profile
(APK) keeps both. Neither build can install APKs itself.

1. Open a Google Play Console developer account: https://play.google.com/console
2. Create the app: name **MinyMask**, package **com.minymask.app**.
3. **Signing key, before the first upload:** under App signing choose "Use an existing key" and give it the Expo key
   (`npx eas-cli@latest credentials -p android`). With a key made by Google, people who already have the APK could not
   update from the Play Store; they would have to uninstall first.
4. Upload the `.aab` from `npm run build:aab` to **Testing → Internal testing**, then closed testing and Production.
5. Fill in the store listing:
   - App icon 512×512 (`assets/icon.png` resized), feature graphic 1024×500, and at least 2 phone screenshots.
   - **Privacy policy URL:** https://minymask.onrender.com/privacy
   - **Delete account URL:** https://minymask.onrender.com/settings?tab=security. Accounts can also be deleted
     in the app under Menu → Settings & privacy → Delete account.
   - **Data safety:** declare that the app collects:
     - email and name; date of birth and gender if someone adds them to the profile
     - photos, videos and voice recordings (user content)
     - messages
     - app interactions

     Data is encrypted in transit (HTTPS). Users can request deletion.
   - **Content rating:** social / user-generated content, with reporting and blocking available.
   - **Target audience:** 13+.
   - **Child safety standards:** Google asks social apps for a public page with them and a contact address.
   - **App access:** a test account for Google's reviewers.
6. Declare the sensitive permissions under App content: full-screen intent (incoming calls), media projection
   (screen sharing in calls), and the `microphone` foreground service (a call goes on when you leave the app).

## iPhone

The same code makes the iPhone app; there is no second project. Builds run on EAS's Macs. Always set
`APP_PLATFORM=ios`, which adds the iPhone-only settings from `app.config.js`.

| What | Command | Needs |
| --- | --- | --- |
| Simulator (proves that it compiles; runs on a Mac with Xcode) | `APP_PLATFORM=ios npx eas-cli@latest build -p ios --profile simulator` | nothing |
| Your own iPhones | `npx eas-cli@latest device:create`, then `APP_PLATFORM=ios npx eas-cli@latest build -p ios --profile preview` | Apple Developer account ($99/year) |
| TestFlight and App Store | `APP_PLATFORM=ios npm run build:ios`, then `npx eas-cli@latest submit -p ios` | Apple Developer account |

The first real-device build asks for the Apple login and makes the certificates. Say **yes** to setting up push
notifications: without that key no message or call reaches a closed app. Updates over the air:
`APP_PLATFORM=ios npx eas-cli@latest update --platform ios --channel production`.

**Links.** Admin → Settings → iPhone app holds the install link (the website's "Get the iPhone app" card) and the update
link with its build number (the prompt in the app). Both must be the App Store or a TestFlight page. The card stays
hidden until there is a link.

What differs from Android:

- **Calls with the app closed** arrive as a notification that rings for up to 30 seconds, with Answer and Decline (hold
  or pull down the notification). It stays silent when the phone is on silent. A full-screen ring like WhatsApp's needs
  CallKit and Apple's VoIP pushes, which aren't built yet.
- **Message text** is written by the server and passes through Expo and Apple, unless Message preview is off in Chat
  settings. The server keeps those settings per iPhone (`push_tokens.prefs`).
- **No screen sharing from the iPhone** (watching someone else's works), and no payment screens (App Store rule).
- Voice messages recorded as WebM (Firefox, or the website before December 2026) don't play on an iPhone.

App Store Connect asks for the same things as Google Play above, plus: a support page with a contact address, age rating
answers, and a note for the reviewer on how reports, blocking and moderation of anonymous posts work.

## Versioning

`eas.json` uses `appVersionSource: remote` and `autoIncrement` on production builds, so the Android `versionCode`
and iOS `buildNumber` go up automatically. Change `version` in `app.json` (for example 1.0.0 → 1.1.0) when you
ship a feature release.

## What's in the app

- **Sign-in:** log in (with 2FA), sign up, email-verification banner, suspension screen with appeal.
- **Bottom bar:** Home · Reels · Friends · Communities · Notifications · You. Top bar: logo · search · messages.
- **Feed:**
  - Filter pill: Everything / Identity / Anonymous / Communities.
  - Stories (view, reply, add), composer, ranked feed, and views.
- **Posts:**
  - Like, comment (replies; reply as "Anonymous · Author"), share or repost, and save.
  - Owner tools: edit, hide likes, who can share, delete.
  - Feed tools: hide post, snooze author, report, remove tag.
  - Instagram-style likes list.
- **People and groups:**
  - Profiles: cover and avatar upload, edit profile, friend / follow / message, block, report.
  - Friends: requests, suggestions, list. Communities: discover, join, post.
- **Messages:**
  - Inbox and message requests, live chat, typing and read status.
  - Photos and videos, animated hearts and emoji (Noto), reactions, emoji picker, replies, unsend, anonymous messages in groups.
  - Voice and video calls, 1:1 and group (WebRTC mesh): mute, camera, flip, speaker, minimize, join banner.
- **Account:** settings (privacy, delete account), saved posts, my anonymous posts.

**Calls need a real build.** Expo Go doesn't include WebRTC, so calls only work in an EAS build
(`npm run build:apk`, or `npx eas-cli@latest build --profile development` for a dev client) and in the web preview.

## Calls and messages while the app is closed (Firebase)

- `google-services.json` (Firebase console → Project settings → Your apps → `com.minymask.app`) must be in this folder
  when you build. It is kept out of git; `.easignore` lets EAS Build take it along. The matching service-account key is
  stored on Expo (`npx eas-cli@latest credentials -p android` → Push Notifications FCM V1), never here.
- **Calls** ring natively, without starting the app: `modules/call-notify` (`CallPush.kt`).
- **Messages and activity** wake `src/lib/push-task.ts`, which gets the text from our own server.
- There is no permanent service or "Ready for calls" notification. Only builds made before Firebase still use one
  (`src/lib/push-build.ts` tells them apart).
- Phones without Google Play services only ring while the app is open.

## Rules for this project

See [AGENTS.md](AGENTS.md):
- Install packages with `npx expo install`.
- Routes live in `src/app/`.
- Never edit `ios/` or `android/` by hand.
