# Bombarossa

An original bomb-and-maze arcade game, online and single-player, for iOS and Android (Expo / React Native + Skia).

```
packages/game-core   game logic shared by client and server: movement, bombs, bots, snapshots,
                     client-side prediction, local/online game sources, tests
apps/server          authoritative WebSocket game server: rooms with codes, lobby, quick match
apps/mobile          Expo app: floating joystick, two themes, sound, haptics, settings
deploy/              Dockerfile + docker-compose + Caddy (automatic HTTPS) for a VPS
tools/               sound-effect generator and a software-rasteriser theme previewer
```

## Features
- Smooth grid movement (corner sliding, walk off your own bomb), 5.1 cells/s
- **Macera**: 12 levels with different missions: catch everyone and find the hidden door, lead lost chicks to their nest, play in the dark, hold out against waves, and finally put out the fuse of Gümbür, the giant bomb. Three enemy kinds (Zıpır wanders, Avcı hunts, Sızıntı seeps through crates). Collected power-ups stay with the player for good
- **Bot Savaşı**: 1-5 bots (easy/normal/hard), or training without bots; 2-6 players online (13x11 arena, 15x13 for 5-6)
- Battles last at most 2:30; for the last 50 seconds walls drop in a spiral from the edge
- Power-ups: bomb, range, speed, kick, throw, remote (the last two use the second button)
- Online: **room codes**, lobby, host starts the match (optionally fills with bots), **quick match**, reconnect after a dropped connection
- Server-authoritative with client-side prediction for your own player and interpolation for the others
- Floating joystick on the left half, tap anywhere on the right half to drop a bomb, haptics
- Themes: Çizgi Film (default) and Piksel; automatic quality fallback for slow phones (e.g. Redmi 9C); optional FPS counter
- Generated sound effects (no licensing issues), settings persisted on the device

## Made for children
- Large targets (60 px and up, bomb button 124 px), icon plus word on every button, a typeface with full Turkish support
- First level teaches by showing: an animated hand points at each control until it has been used
- Every level finished earns at least one star; stars unlock hats. No streaks, timers, ads, purchases or random rewards
- Failing is met with a kind word and a slightly easier next try (`withHelp`)
- Online players only ever see nicknames from a fixed list (`nicknames.ts`, enforced by the server); there is no chat
- Sharing and technical settings sit behind a parental gate; parents can turn online play off and set a break reminder
- Nothing flashes more than three times a second; the phone's "reduce motion" setting is respected

## Local development

```bash
npm install
npm test                 # game-core + server tests
npm run typecheck
npm run server           # ws://localhost:8080  (GET /health for a liveness check)
npm run preview -- out   # renders theme previews (PNG) into ./out without a phone
npx tsx tools/preview/kit.ts kit.png   # every hat and icon on one sheet
python3 tools/generate-sfx.py   # regenerates apps/mobile/assets/sfx/*.wav
```

The app contains native modules (Skia, audio), so Expo Go is not enough: build the app with the workflows below.

## Server on your VPS

You need a domain pointing to the VPS (DNS A record, e.g. `oyun.example.com`) and ports 80/443 open.

```bash
# on the VPS (Ubuntu/Debian)
curl -fsSL https://get.docker.com | sh
git clone https://github.com/mifarosa/bombarossa.git && cd bombarossa/deploy
cp .env.example .env && nano .env        # set DOMAIN=oyun.example.com
docker compose up -d --build
curl https://oyun.example.com/health     # {"ok":true,...}
```

Update: `git pull && docker compose up -d --build`. Logs: `docker compose logs -f server`.
Caddy fetches and renews the TLS certificate by itself and proxies the WebSocket.

Then tell the app where the server is, either way:
- GitHub → Settings → Secrets and variables → Actions → **Variables** → `SERVER_URL` = `wss://oyun.example.com` (used by the next build), or
- in the app: **Ayarlar → Büyükler için → Sunucu adresi** (no rebuild needed).

## iOS → TestFlight (GitHub Actions)

`.github/workflows/ios.yml` builds on a macOS runner and uploads to TestFlight. One-time setup:

1. App Store Connect: create an app record whose bundle ID is `com.farukgul.bombarossa` (`ios.bundleIdentifier` in `apps/mobile/app.json`).
2. App Store Connect → Users and Access → Integrations → create an API key with the **Admin** role (App Manager cannot create the cloud distribution certificate). Download the `.p8`.
3. GitHub → Settings → Secrets and variables → Actions → **Secrets**: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (full file contents), `APPLE_TEAM_ID`.
4. Actions → **iOS → TestFlight** → Run workflow. The build appears in TestFlight after Apple processes it (add yourself to an Internal Testing group once).

## Android APK (GitHub Actions)

Actions → **Android APK** → Run workflow → download the `bombarossa-android-N` artifact (a zip containing `app-release.apk`) → copy to the phone → open it and allow installs from unknown sources. No Google Play account needed. Each build gets a higher version code, so new APKs install over old ones.

## Notes
- The app icon is generated from code: `npx tsx tools/preview/icons.ts apps/mobile/assets [previewDir]` (iOS icon, Android adaptive layers, themed icon, splash).
- Online uses `wss://` only in production: iOS/Android block plain `ws://` to remote hosts.
- The typeface is Grandstander (SIL Open Font License, `apps/mobile/assets/fonts/OFL.txt`). All other art, sounds and music are generated by the code in this repository.
