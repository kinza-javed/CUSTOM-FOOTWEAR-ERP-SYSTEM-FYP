# Footwear ERP — Mobile app (Android / iOS)

React Native app built with **Expo SDK 58** and **Expo Router**. It talks to the same Django API as the web app,
so every figure (stock, ledgers, profit) is identical on both.

> Status: first release of the mobile app (FYP-III scope). It covers the owner's daily on-the-go tasks.
> Shipments, settings, user management, exports and detailed reports stay in the web app.

## Features

| Screen | What it does |
|---|---|
| Sign in | Owner/Admin login. The server address can be changed on this screen (useful on a LAN). |
| Dashboard | Sales and receivables, 30-day profit, stock by location, low stock, recent activity. |
| Production | Latest piece-rate entries; **Log production** with the same upper-pool / finished-stock rules. |
| Inventory | Products with Pakistan / transit / KSA stock; product detail with variants and margin. |
| Sales | Invoices with filters; **New invoice** with live Smart Skip preview; record payments. |
| More → Directory | Buyers, workers, salesmen, suppliers with balances, statement and pay / receive payment. |
| More → Profit & loss | Revenue against every cost source for 30 days / 90 days / 12 months / all time. |

Only accounts with the **OWNER** or **ADMIN** role can sign in, exactly like the web dashboard.

## Security

- JWT access and refresh tokens are stored with `expo-secure-store` (Android Keystore / iOS Keychain,
  `WHEN_UNLOCKED_THIS_DEVICE_ONLY`), never in plain storage.
- Expired access tokens are refreshed automatically; if the refresh fails the user is signed out.
- Signing out revokes the refresh token on the server (`/auth/logout/`).
- Use an `https://` server address for anything outside your own network.

## Run it

Requirements: Node.js 20+, the backend running (see `../Website/backend/README.md`), and either an Android
emulator, an iPhone/Android phone with a development build, or a browser for a quick preview.

```bash
cd Mobile
npm install
cp .env.example .env        # set EXPO_PUBLIC_API_URL
npx expo start              # press a for Android, i for iOS, w for web
```

API address examples:

| Where the app runs | `EXPO_PUBLIC_API_URL` |
|---|---|
| Android emulator, backend on the same PC | `http://10.0.2.2:8000/api/v1` |
| Real phone on the same Wi-Fi | `http://<PC-LAN-IP>:8000/api/v1` (also add that IP to `DJANGO_ALLOWED_HOSTS`) |
| Deployed server | `https://erp.example.com/api/v1` |

Start the backend so the phone can reach it: `python manage.py runserver 0.0.0.0:8000`.

> Expo Go for SDK 58 may not yet be in the app stores. If Expo Go refuses the project, create a development
> build: `npx expo run:android` (Android Studio) or `npx eas-cli@latest build --profile development`.

## Build an installable APK / AAB

`eas.json` already defines the build profiles:

| Profile | Output | Server address allowed |
|---|---|---|
| `preview` | APK to install on phones for testing | `http://` on the local network **and** `https://` |
| `production` | AAB for Google Play | `https://` only (Android blocks unencrypted traffic) |

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview      # APK for testing
npx eas-cli@latest build --platform android --profile production   # AAB for Google Play
```

Without an Expo account you can build the APK locally with Android Studio installed:

```bash
ALLOW_HTTP=true npx expo prebuild --platform android
cd android && ./gradlew assembleRelease     # android/app/build/outputs/apk/release/app-release.apk
```

CI (job `android`) builds this APK on every push, uploads it as an artifact and runs the Maestro smoke test
in `.maestro/` on an Android 14 emulator. The app requests only the INTERNET permission and disables
Android backup, so tokens and data are not copied into cloud backups.

## Quality checks

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint (eslint-config-expo)
npm test            # Jest unit tests (__tests__/)
npx expo export --platform android   # proves the JS bundle compiles

# End-to-end (Playwright, phone viewport) against a running API with demo data:
EXPO_PUBLIC_API_URL=http://localhost:8000/api/v1 npm run build:web
npx playwright install chromium
E2E_EMAIL=<owner e-mail> E2E_PASSWORD=<password> npm run test:e2e
```

## Project layout

```
src/
  app/                 Expo Router screens (file = route)
    (tabs)/            Dashboard, Production, Inventory, Sales, More
    invoice/           [id] detail, new
    product/[id].tsx   product detail
    contact/[id].tsx   ledger statement + payments
    production/new.tsx log production
    contacts.tsx, finance.tsx, sign-in.tsx, _layout.tsx
  components/ui.tsx    shared UI (cards, rows, fields, searchable select)
  lib/                 API client, auth, secure storage, config, types, formatting
```
