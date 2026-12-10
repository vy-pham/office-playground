# Office Playground

A cozy low-poly 3D world for remote teams, running in the browser and as an iOS/Android app. Make a chibi character, walk around a Vietnamese-style garden, have tea, go fishing, play folk board games, work at your own desk, join meetings, and talk by voice with the people standing near you.

**Live demo:** https://office.phamgiavy.com (sign in with a one-time code sent to your email).

![Main courtyard](docs/images/courtyard.jpg)

- **Six areas:** courtyard, tea terrace, lotus lake, games yard, office and spa. Each area is its own realtime room.
- **Realtime multiplayer:** movement, chat, emotes, animals and game state are all checked by the server.
- **Day and night follow the real sky.** Lunar New Year (Tết) turns on by itself according to the lunar calendar.
- **Proximity voice and screen sharing** through LiveKit.
- **Mobile apps** built with Capacitor, with push notifications.
- **Vietnamese and English** throughout.

---

## Contents

- [Features](#features)
  - [Character creator](#character-creator)
  - [Moving around and the map](#moving-around-and-the-map)
  - [Courtyard: objects and animals](#courtyard-objects-and-animals)
  - [Tea terrace](#tea-terrace)
  - [Lotus lake and fishing](#lotus-lake-and-fishing)
  - [Games yard: Vietnamese folk games](#games-yard-vietnamese-folk-games)
  - [Office: personal desks, focus table, meeting room](#office-personal-desks-focus-table-meeting-room)
  - [Spa: pool, hot tubs, bedrooms](#spa-pool-hot-tubs-bedrooms)
  - [Private rooms](#private-rooms)
  - [Real day/night sky and Tết](#real-daynight-sky-and-tết)
  - [Social features](#social-features)
  - [Voice chat by area](#voice-chat-by-area)
  - [Mobile](#mobile)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Running locally](#running-locally)
- [Authentication](#authentication)
- [Server configuration](#server-configuration)
- [Deployment](#deployment)
- [Mobile app build](#mobile-app-build)
- [Roadmap](#roadmap)

---

## Features

### Character creator

![Character creator](docs/images/character.jpg)

- **Built from primitives:** characters are made of basic three.js shapes, so there are no model files to load.
- **Options:** skin, eyes, eyebrows, mouth, facial hair, hair style and colour, outfit and accessories.
- **Faces:** drawn on a canvas texture; characters blink.
- **Preview:** you can rotate it, and a **Randomise** button picks a random look.
- **Saved on the server:** stored as JSONB and validated with zod. Changes appear for everyone at once.

### Moving around and the map

![Map](docs/images/map.jpg)

**Getting around**

- **Click to walk.** A* pathfinding runs on a 0.5 m grid, and the path is smoothed.
- **Keyboard:** WASD or the arrow keys; hold Shift to run.
- **Touch:** a joystick, plus one-finger rotate and pinch zoom.
- **Mouse:** hold the right button to orbit the camera and look up.
- **Collisions** slide along walls, and trees that block the camera fade out.

**Map and areas**

- Gates lead to other areas, with a fade and a title card.
- The **map** (M) shows all six areas with everyone as a dot. Click anywhere to walk there, even in another area.
- An **onboarding tour** (9 steps) teaches movement, objects, chat, emotes, the map, status and rooms. Each step finishes when you do the action.

### Courtyard: objects and animals

All interactions use one shared framework: data in `packages/shared/src/world/interactions.ts`, with range checks on the server. Press F or 1/2/3, or click the object.

**Objects**

- Sit on stone benches.
- Switch the lanterns on and off for everyone.
- Hug a tree, pick up a leaf, or kick a tree to drop an apple. The first player to grab the apple gets it.
- Draw a daily fortune stick at the small altar (24 bilingual fortunes).
- Pin notes on a shared notice board.
- Check everyone's local time on the clock.

**Animals** (simulated on the server at 10 Hz)

- **Dog:** follows people and fetches sticks you throw.
- **Cat:** naps on empty benches; pick it up or shoo it away to sit.
- **Birds:** perch and peck, scatter when you come close, and flock to seed you scatter.
- **Koi:** swim in the pond in sync on every client.

### Tea terrace

![Tea terrace](docs/images/tea.jpg)

- **Tea:** brew a pot (it steeps for 8 seconds) and put it on the table. Anyone can pour from its 6 cups, even while seated.
- **Coffee:** a phin filter drips for 20 seconds in your hand before you can drink.
- **Sips:** you drink one sip at a time (3 sips for tea, 4 for coffee) and can put the cup down.
- **Shared state:** the server tracks pots, cups, sips and cooling. A pot is cleared after 20 minutes.
- **Also here:** aquariums where you can sprinkle food and the fish swim up, plus a resident cat.

### Lotus lake and fishing

![Lotus lake](docs/images/lake.jpg)

**Fishing**

- Cast at one of 4 spots, wait for the bobber to sink, then strike in time.
- Rarer fish give you less time: from 1.2 s down to 0.65 s.
- 8 species, each with a random weight.
- Your **fish bag** is saved in the database. Release fish back into the lake when you stand near the water.
- **Leaderboards:** each player's heaviest fish, and the most catches in the last 7 days.

**Ducks:** throw bread from the basket and a mother duck and her ducklings swim over to eat it.

### Games yard: Vietnamese folk games

![Games yard](docs/images/games.jpg)

- Four low tables. Each 3D board shows the real game in progress.
- Anyone in the area can watch; sit at an empty seat to play.
- Every move is validated on the server (`packages/shared/src/games/`).

| Game               | Rules                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------ |
| **Ô ăn quan**      | Mancala-style sowing in either direction, chain captures, 10-point "mandarin" squares      |
| **Cờ caro**        | Gomoku on a 15×15 board, five in a row wins                                                |
| **Cờ gánh**        | 5×5 capture game: you capture by flanking or by blocking                                   |
| **Bầu cua cá cọp** | Multiplayer dice betting with play points: 100 per day, bets of 1/5/10, a daily scoreboard |

### Office: personal desks, focus table, meeting room

![Office](docs/images/office.jpg)

**Personal desks**

- Sit at a desk and **claim it**. It gets a brass name plate that everyone can see.
- Decorate it with up to 3 items: plant, cactus, coffee, photo, lamp, books, rubber duck, globe.
- Saved in Postgres.

**Focus table**

- A shared **pomodoro** of 25 minutes of focus and 5 minutes of break.
- The tomato timer in the middle turns red during focus and green during breaks.
- Your status switches to "Focusing" by itself, and a chime marks each phase change.

**Meeting room**

![Meeting room](docs/images/meeting.jpg)

- Sitting down sets your status to "In a meeting".
- With LiveKit configured, you can join the call and **share your screen onto the 3D display** for the whole area. Everyone gets a "View large" button.

### Spa: pool, hot tubs, bedrooms

![Spa](docs/images/spa.jpg)

**Pool**

![Swimming pool](docs/images/spa-pool.jpg)

- Walk into the water to swim: only your head shows, with ripples around it.

**Bath house**

![Hot tub](docs/images/spa-tub.jpg)

- Two wooden tubs for 2 people and a stone tub for 4, with steam.
- Seated players sit chest-deep in the water.

**Bedrooms**

![Bedroom](docs/images/spa-bed.jpg)

- Four rooms, each with a double bed.
- Lying down puts your character on its back with its eyes closed.

**Asking to join**

![Asking to join](docs/images/spa-ask.jpg)

- If a tub or bed already has someone in it, you have to **ask to join**.
- The person who got in first sees an "Allow / Decline" dialog. The request expires after 30 seconds.
- If that person leaves, the next person in decides.
- The server keeps track of who arrived first and checks the free seat and the distance again on approval.
- **Poses** (lying, soaking, swimming) are worked out from the seat and position, so every client sees the same thing.

### Private rooms

![Rooms](docs/images/rooms.jpg)

- **Any room:** the shared room is open to everyone. Anyone can also create a private room with a password; each one is a full separate copy of the world.
- **Invite links:** `/r/<id>#k=<code>` takes people straight in. Anyone who enters once becomes a member.
- **Owner panel:**
  - name and description;
  - change the password;
  - reissue the invite link (the old one stops working);
  - see who is online;
  - kick or ban people.

### Real day/night sky and Tết

![Night](docs/images/night.jpg)

**Sky**

- Sun and moon positions, moon phase, and sunrise and sunset times are calculated astronomically for the office location (Ho Chi Minh City by default).
- Lighting and shadows follow the sun. At night you get moonlight, stars and glowing lanterns.
- **Preview another time:** add `?time=18:30` or `?time=2026-12-24T21:00`. Add `&speed=600` to fast-forward.

**Tết**

![Tết fireworks](docs/images/tet.jpg)

- Lunar New Year turns on by itself from 7 days before to the 9th day of the lunar year. A lunar table covers 2026–2036.
- **Decorations:** apricot and peach blossoms, couplets, red lanterns and a banner.
- **Greeting card:** counts down to Tết.
- **New Year's Eve:** a 10-second countdown, then fireworks.
- **Red envelopes (lì xì):** one per day, credited as play points.
- **Calligraphy:** a calligrapher gives you one character per day (Phúc, Lộc, Thọ…) with its meaning.
- **Preview:** `?time=2027-02-05T23:59:50`.

### Social features

**Chat**

- Area chat, plus a room-wide channel you can switch on or off.
- Speech bubbles appear over heads, and the server rate-limits spam.

**People and presence**

- A **People** list: click someone to walk to them.
- Opening a new tab hands the session over from the old one.
- Reloading puts you back where you were.

**Emotes (R)**

- Wave, clap, heart, laugh, thumbs up, celebrate.
- Your character animates and an emoji floats up for everyone in the area.

**Work status**

- Options: Working, Focusing, In a meeting, Break, each with a note and an optional timer.
- Status turns to Away by itself after 5 idle minutes.
- Idle "Working" characters exercise on their own.

**Other**

- **Colleague bots:** optional server-side bots wander, sit, drink tea and chat so the shared room feels alive. They go through the same code paths as real players, so the server validates them too.
- **Ambient sound:** generated with WebAudio. Birds and cicadas by day, crickets at night, water near the lake.

### Voice chat by area

- Built on **LiveKit**. Each area of each room is its own voice channel. The server issues mic-only tokens for the area you are standing in.
- **Distance:** volume falls off from 3 m and goes silent at 14 m. Streams from people out of range are dropped to save bandwidth.
- **Indicators:** mic on/off and a "speaking" ring on name tags and in the People list.

### Mobile

![Mobile](docs/images/mobile.jpg)

**Mobile browser**

- Joystick, swipe to orbit, pinch to zoom.
- The toolbar scrolls when it is too wide, and the greeting card shrinks to fit.

**Native app** (iOS/Android, built with Capacitor)

- Refresh tokens are kept in the **Keychain / Keystore**.
- **Push notifications** (FCM / APNs) when someone @mentions you or pins a note in your room.
- Deep-link invites, Android back-button handling, and safe-area insets.

---

## Tech stack

| Layer       | Technology                                                                                |
| ----------- | ----------------------------------------------------------------------------------------- |
| Language    | TypeScript everywhere, pnpm monorepo                                                      |
| Web client  | React 19, Vite, **React Three Fiber** + drei (three.js), Zustand, Tailwind CSS 4          |
| Server      | Node.js, Express 5, **WebSocket (`ws`)** realtime hub with authoritative simulation       |
| Data        | PostgreSQL + **Drizzle ORM** (PGlite embedded Postgres for dev/tests), migrations         |
| Shared      | zod schemas, world layout, collision, pathfinding, game rules shared by client and server |
| Auth        | Email one-time code, short-lived JWT access tokens, rotating refresh tokens               |
| Voice/video | LiveKit (spatial voice per area, screen share in the meeting room)                        |
| Mobile      | Capacitor (iOS/Android), FCM HTTP v1 and APNs push                                        |
| Quality     | Vitest, Playwright end-to-end checks, Biome lint/format, strict typecheck                 |
| Hosting     | VPS: Docker + nginx (web, API, Postgres), Resend (email)                                  |

## Architecture

```
apps/
  server/    Express 5 API + WebSocket hub, Drizzle ORM, PostgreSQL (PGlite when no Postgres)
  web/       Vite + React 19 + Tailwind 4, React Three Fiber scene, Capacitor iOS/Android
packages/
  shared/    zod schemas, realtime protocol, world maps, collisions, interactions, game rules
infra/       docker-compose: Postgres, Mailpit, LiveKit
docs/        roadmap, e2e checklist, screenshots
```

**The server is authoritative**

- Each (room, area) pair is an in-memory `Room` on the server. It handles:
  - movement limits;
  - interaction range checks;
  - animals, tea, fishing and pomodoro timers;
  - board game rules;
  - the ask-to-join flow.
- The client only sends intents, such as `move`, `interact`, `say` or `answer`.

**Shared code**

- `packages/shared` holds the world data (props, seats, gates, footprints) and the realtime protocol. Client and server use the same collision and validation code.

**Protocol**

- Messages are JSON over a single WebSocket at `/ws`, validated with zod. See `packages/shared/src/realtime.ts`.
- Before closing a socket, the server sends a `bye` message with the close code, because some proxies drop close frames.

**Persistence**

- Postgres stores users, characters, status, rooms and bans, desks, catches, notes and push tokens.
- Live world state stays in memory, so the server runs as a single instance.

## Running locally

Requirements: Node ≥ 22.13 and pnpm 10. Docker is optional.

```bash
pnpm install
```

**Option 1: full setup with Docker** (real Postgres, email delivered to Mailpit)

```bash
pnpm infra:up
cp apps/server/.env.example apps/server/.env
pnpm dev
```

- Web: http://localhost:5173
- API: http://localhost:4000 (the web app calls it through Vite's `/api` proxy)
- Mailpit inbox, where the login codes arrive: http://localhost:8025

**Option 2: no Docker**

```bash
pnpm dev
```

- The server falls back to PGlite, an embedded Postgres that keeps data in memory, and **prints login codes to its log**.
- To keep data between restarts, set `PGLITE_DIR=.data/pglite`.

| Command                        | What it does                                                      |
| ------------------------------ | ----------------------------------------------------------------- |
| `pnpm dev`                     | Run the API and the web app                                       |
| `pnpm test`                    | Tests (the server uses PGlite, no Docker needed)                  |
| `pnpm typecheck`               | Type check                                                        |
| `pnpm lint` / `pnpm format`    | Biome                                                             |
| `pnpm build`                   | Production build                                                  |
| `pnpm db:generate`             | Generate a migration after editing `apps/server/src/db/schema.ts` |
| `pnpm infra:up` / `infra:down` | Start / stop Postgres, Mailpit and LiveKit                        |

Migrations run automatically when the server starts. Manual end-to-end scenarios are listed in [docs/e2e-checklist.md](docs/e2e-checklist.md).

## Authentication

**Login and tokens**

1. `POST /auth/request-code { email }` sends a 6-digit code that expires in 10 minutes.
   - You can ask for a new code every 60 seconds, and at most 5 per hour.
   - The response is the same whether or not the account exists.
2. `POST /auth/verify { email, code }` creates the account if needed and returns:
   - an `accessToken` (JWT, valid for 15 minutes);
   - a `refreshToken` (valid for 30 days).

   Five wrong guesses cancel the code.
3. Send API calls with `Authorization: Bearer <accessToken>`.
4. `POST /auth/refresh { refreshToken }` rotates the pair. If an already-rotated refresh token is used again, the server revokes all of that user's sessions.
5. `POST /auth/logout { refreshToken }`.

**Storage**

- Login codes are stored as an HMAC and refresh tokens as SHA-256.
- Access tokens live only in memory.
- Refresh tokens are kept in localStorage on the web and in the Keychain / Keystore in the mobile apps.

**Other endpoints**

- Profile: `/me`, `/me/character`, `/me/status`, `/me/push-token`.
- Rooms: `/rooms`, `/rooms/:id/join`, `/rooms/:id/invite`, `/rooms/:id/desks/:desk`.
- Voice: `/rooms/:id/voice-token`.

## Server configuration

See [apps/server/.env.example](apps/server/.env.example).

**Required in production** (`NODE_ENV=production`)

- `JWT_SECRET` (at least 32 characters)
- `DATABASE_URL`
- `SMTP_URL`

**Optional**

- `ALLOWED_EMAIL_DOMAINS=company.com`: only allow company email addresses to sign in.
- `CORS_ORIGINS`: add `capacitor://localhost,https://localhost` for the mobile apps.
- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`: turn on voice. Without them the Voice button is hidden.
  - For development, `pnpm infra:up` starts LiveKit at `ws://localhost:7880` with key `devkey` and secret `secret`.
- `BOTS`: number of colleague bots in the shared room. Default 10, `0` turns them off, maximum 30.
- Push: `FCM_SERVICE_ACCOUNT` for Android; `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID` and `APNS_PRODUCTION` for iOS.

## Deployment

Everything runs on one VPS (Singapore). [.github/workflows/deploy.yml](.github/workflows/deploy.yml) runs on every push to `main`:

- Builds the web app (`VITE_API_URL=https://api-office.phamgiavy.com`) and the server image from [apps/server/Dockerfile](apps/server/Dockerfile) on GitHub's runners. The VPS never builds.
- Ships the image over SSH (`docker save | docker load`) and the web files with rsync, then restarts the server with Docker Compose and checks `/health`.
- Repository secrets: `VPS_HOST`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`.

**On the VPS**

- nginx serves the web app (office.phamgiavy.com) and proxies the API and WebSocket (api-office.phamgiavy.com). HTTPS comes from certbot.
- Postgres runs in Docker next to the server. Migrations run when the server starts (`MIGRATIONS_DIR=/app/drizzle`).
- The server's `.env` sets `NODE_ENV=production`, `TRUST_PROXY=1`, `JWT_SECRET`, `DATABASE_URL`, `SMTP_URL`, `MAIL_FROM` and `CORS_ORIGINS`.
- Run **one instance**, because the world state lives in memory.

**Resend (email)**

- Use port 2587: `smtp://resend:<API_KEY>@smtp.resend.com:2587`.

## Mobile app build

```bash
cd apps/web
VITE_API_URL=https://api.example.com VITE_PUSH=1 pnpm mobile:sync   # build web + copy into android/ios
pnpm android    # open Android Studio
pnpm ios        # open Xcode
```

**Live reload on a device:**

```bash
CAP_SERVER_URL=http://<LAN-IP>:5173 pnpm exec cap run android
```

**App id:** `com.officeplayground.app` by default. To change it, set `CAP_APP_ID` before the first `cap sync`.

**Push notifications**

- **Android:** add `google-services.json` to `apps/web/android/app/`. Don't commit it. Don't build with `VITE_PUSH=1` without this file.
- **iOS:** turn on the Push Notifications capability in Xcode, then set the APNs variables on the server.

## Roadmap

The milestone history, from M0 (auth) to M22 (spa), is in [docs/roadmap.md](docs/roadmap.md) (in Vietnamese).
