# PuraReserva Mobile

🇪🇸 [Versión en español](README.md) (the full README)

A mobile app (Expo and React Native, iPhone and Android) to browse tours in Guanacaste, Costa Rica, see departures with free spots, book and pay a deposit. It is the second client of [PuraReserva](https://github.com/Frandercc1234/purareserva), a web app already in production: same Supabase backend, same business rules. Tour operators can also sign in and see their agenda, read-only.

**This is a personal portfolio project.** Payments run in Stripe **test mode** only: no real money is charged. The tours and operators in the demo are sample data.

|                 |                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Web demo        | https://purareserva-movil.vercel.app                                                                                       |
| Android APK     | [Latest version on GitHub Releases](https://github.com/Frandercc1234/purareserva-mobile/releases/latest) (69 MiB, Android) |
| Video (55 s)    | https://youtu.be/B4Rn2YGP6J8                                                                                               |
| Backend and web | https://github.com/Frandercc1234/purareserva                                                                               |

<p>
  <img src="design/capturas/app/01-explorar.png" alt="Explore: tour list with search and filters" width="220">
  <img src="design/capturas/app/03-tour.png" alt="Tour detail with price, deposit and Book button" width="220">
  <img src="design/capturas/app/operador/03-agenda.png" alt="Operator agenda with the occupancy of each departure" width="220">
</p>

## What it shows

- **A native app on a real backend:** Supabase reads under production RLS, and three `/api/movil` routes added to the web app without changing its behavior.
- **Maestro E2E tests** on an Android emulator in GitHub Actions: 7 flows.
- **Mobile accessibility:** roles and labels, 44 px touch targets, dynamic text, `aria-live` on the web, reduced-motion support. VoiceOver was checked by hand on an iPhone.
- **RLS tested through the app's own client** against a local database with the web app's migrations.
- **Offline mode:** cached tours and saved bookings are readable without a network.
- **Signed release in CI:** the APK is built, signed in a separate job (third-party build code never sees the keystore), tested on an emulator against production, and published with its SHA-256.
- Local notifications, deep links and an AI assistant that shares the web app's endpoint.

## How it was made

I built this with Claude Code. I defined the scope and the rules, approved the design and the texts, reviewed every PR and tested the app on my iPhone. The full blueprint is in [`CLAUDE.md`](CLAUDE.md) (in Spanish).

## Backend changes

Made in [purareserva](https://github.com/Frandercc1234/purareserva) in two steps: [PR #10](https://github.com/Frandercc1234/purareserva/pull/10) before the app was built (shared booking logic, three `/api/movil` routes and CORS; **no schema changes**), and [PR #11](https://github.com/Frandercc1234/purareserva/pull/11) afterwards, when the app could already book (a daily booking limit and protected demo credentials, with **two migrations, 0007 and 0008**, plus a daily restore job).

## CI

Three workflows: **CI** (lint, types, tests, RLS tests), **E2E Android** (7 Maestro flows on an emulator) and **Release Android** (`comprobar-keystore` → `compilar` → `firmar` → `probar` → `publicar`). Measured timings are in the [Spanish README](README.md).

## Install the APK

1. Download the `.apk` from the [latest Release](https://github.com/Frandercc1234/purareserva-mobile/releases/latest) in your phone's browser.
2. When Android asks, allow installs from that browser and open the file.

The APK is signed and its SHA-256 is in the Release notes, so you can check that the downloaded file is the published one.

## Run it

```
npm install
cp .env.example .env   # fill in the EXPO_PUBLIC_* variables
npx expo start         # scan the QR with Expo Go (SDK 58), or: npm run web
```

Tests: `npm run lint`, `npm run typecheck`, `npm test`. More in the [Spanish README](README.md) (tests, CI timings, decisions and the full list of limits).

## Main limits

- Not on Google Play or the App Store: APK, Expo Go and a web version only.
- Local notifications only (no remote push).
- TalkBack was not tested (no Android phone for manual testing); VoiceOver was.
- Maestro does not cover iOS.
- On the web version, booking tokens live in `localStorage` and the `/reserva/<token>` URL.
- Stripe in test mode: card `4242 4242 4242 4242`.
