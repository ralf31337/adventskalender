# Adventskalender – Specification

This document is the reference for the app. Changes to the app start here: update the spec, then the implementation.

## 1. Purpose

A web-based advent calendar with 24 doors. Behind each door is a question. A playful AI character (a Christmas elf, powered by Ollama) chats with the user about the question, gives hints, entertains them and recognises when the correct answer has been given. Multiple users can use the same instance; each is identified by a keyword. An admin maintains questions, AI settings and the background image.

## 2. General

| Topic | Decision |
|---|---|
| Language (UI and AI) | German |
| Target devices | Tablet first, works on mobile, works on desktop |
| Tech stack | TypeScript everywhere; Node 24; Fastify backend; React + Vite frontend; plain CSS |
| Runtime | Single Docker container (`node:24-alpine`) |
| Default port | `3024` |
| Persistence | JSON files and uploads in the mounted volume `/data` |
| Timezone | `Europe/Berlin` |
| Reverse proxy | Provided and configured by the operator, not part of this project |

## 3. Users

### 3.1 Keyword login
- On first visit the user sees a login screen and enters a keyword (any text, 1–64 characters).
- The keyword is normalised (trimmed, lowercased). Same keyword = same user. Unknown keywords create a new user.
- There is no further security by design – the keyword is only an identifier.
- The keyword is stored in a signed, httpOnly cookie `ak_user` (`SameSite=Lax`, 60 days, path `/`).
- The calendar header shows the keyword and an **Abmelden** (logout) button which clears the cookie and returns to the login screen.

### 3.2 Progress
For each user and door the app stores:
- whether the door has been opened (and when),
- whether the question has been solved (and when),
- the complete chat history.

## 4. Calendar

- 24 doors, numbered 1–24, displayed in a shuffled but fixed order (same for every user).
- Grid layout: 6×4 on landscape tablets/desktops, 4×6 on portrait tablets, 3×8 on phones.
- Background: the image uploaded by the admin; if none, a default winter gradient.
- Light falling snow animation in the background.
- Look: calm, Nordic palette (petrol, mauve, glacier blue, sage, frost white), light sans-serif type. No classic red/green/gold.
- Doors are 20% transparent (closed and opened), solved doors 90% transparent, so the background image shows through.
- Door states:
  - **locked** – date not reached; shows the number, slightly dimmed; tapping shows a "Noch nicht…" hint.
  - **closed** – unlocked but never opened.
  - **opened** – opened, not yet solved.
  - **solved** – shows a "gelöst" badge.
- Opening a door plays a flip animation and opens the chat view for that door.

### 4.1 Unlock rule
- Door N is unlocked when the current date in `Europe/Berlin` is on or after December N of the current year.
- Exception: if the admin has enabled **Alle Türchen offen** for a user (see 6.5), all 24 doors are unlocked for that user regardless of the date. Intended for testing in advance.
- Unlocking is enforced on the server; locked doors cannot be opened or chatted with via the API.
- The environment variable `FAKE_DATE` (ISO date, e.g. `2026-12-10`) overrides "today" for testing.

## 5. Chat with the AI

### 5.1 Character and goal
- The AI is a cheerful Christmas elf. Its main goals are to **help and entertain** the user, not just to verify answers.
- The persona text is editable by the admin (see 6.3); a sensible default is shipped.

### 5.2 Flow
1. When a door is opened for the first time, the server requests an **opening message** from the AI: it greets the user, presents the question playfully and may add a little story or fun fact.
2. The user chats freely: tries answers, asks for hints, jokes, asks about the topic.
3. The AI stays in character, gives hints step by step (getting more concrete over time), asks guiding questions, cheers the user on and gently steers back to the riddle.
4. The AI **never reveals the answer**, even when asked directly.
5. When the user gives the correct answer (or one with the same meaning), the door is marked **solved**. The UI celebrates with a **snowflake burst** animation and the AI congratulates.
6. After solving, the chat stays open: the user can keep chatting and the AI may tell more about the topic.
7. Reopening a door continues the saved conversation.

### 5.3 Technical
- Each turn calls Ollama `POST /api/chat` (non-streaming) with:
  - a system prompt containing persona, question, correct answer, optional hint and the rules above,
  - the full chat history of that user and door.
- Structured output via Ollama `format` JSON schema: `{ "guess": string, "solved": boolean, "reply": string }`. The model first extracts the guess from the last message, then judges it generously (spelling variants, typos, numbers as words, synonyms), then writes its reply. Field order matters for answer quality.
- After a door is solved, the AI may name the answer openly.
- If the user's message, normalised, exactly matches the stored answer, the door is marked solved regardless of the AI verdict.
- Once solved, a door stays solved.
- The correct answer and hint are **never** sent to the browser.
- While waiting, the UI shows a typing indicator. If Ollama is unreachable or returns garbage, a friendly error is shown and the user message is not lost.

## 6. Admin section (`/admin`)

### 6.1 Password
- No environment variable. On first visit, if no password exists, the admin sees **Passwort festlegen** (set password, min. 6 characters).
- The password is stored as a scrypt hash in `/data/admin.json`.
- Login sets a signed, httpOnly admin cookie (`ak_admin`, 7 days). Logout button available.
- The password can be changed in the admin section (requires the current password).
- Note: until the password is set, anyone reaching `/admin` can set it – set it right after installation.

### 6.2 Questions
- Editor for all 24 doors: question, answer, optional hint (extra material for the AI).
- Length limits: question 5,000, answer 5,000, hint 20,000 characters. Validation errors name the door and the field that is too long or missing.
- Saved in `/data/questions.json`.

### 6.3 AI settings
- Ollama host (default `host.docker.internal`) and port (default `11434`).
- **Verbindung testen** (test connection) button.
- Model dropdown populated from Ollama `GET /api/tags`.
- Editable persona text.
- Saved in `/data/settings.json`.

### 6.4 Background image
- Upload PNG, JPG or WebP, max 10 MB, with preview.
- **Entfernen** (remove) button restores the default background.
- Stored as `/data/uploads/background.<ext>`, served at `GET /api/background`.

### 6.5 Users
- List of users with number of opened and solved doors.
- Checkbox **Alle Türchen offen** per user: unlocks all doors for that user, takes effect immediately. Unchecking makes the user follow the date again; already opened doors stay opened.
- Reset a user's progress, delete a user.

## 7. Data (`/data` volume)

| Path | Content |
|---|---|
| `questions.json` | `[{ day, question, answer, hint? }]` × 24, seeded with German placeholders on first start |
| `settings.json` | `{ ollamaHost, ollamaPort, model, persona, backgroundFile? }` |
| `admin.json` | `{ passwordHash }` – created when the password is set |
| `secret` | random key for signing cookies, generated on first start |
| `uploads/` | background image |
| `users/<id>.json` | `{ keyword, createdAt, unlockAll?, doors: { [day]: { openedAt, solved, solvedAt?, messages: [{ role, content, at }] } } }`; `<id>` is a hash of the keyword |

Writes are atomic (write temp file, then rename) and serialised per file.

## 8. HTTP API

Serving below a path (e.g. `https://example.com/adventskalender`) needs **no configuration**:
- The frontend uses only relative URLs. A small inline script at the top of `index.html` derives the base URL from the browser location (path without a trailing `/admin`, always ending in `/`) and inserts a `<base>` element before the assets load.
- The server drops any prefix in front of `/api/` and `/assets/`, so it works whether or not the reverse proxy strips the prefix. All other GET paths return `index.html`.
- `GET /healthz` is available for the container healthcheck.

User (cookie `ak_user`):
- `POST /api/login { keyword }`, `POST /api/logout`, `GET /api/me`
- `GET /api/calendar` – doors with `day`, `unlocked`, `opened`, `solved`
- `POST /api/doors/:day/open` – returns question, solved flag and messages; creates the opening message on first open
- `POST /api/doors/:day/chat { message }` – returns the AI reply and the solved flag
- `GET /api/background` – background image or 404
- `GET /api/health`

Admin (cookie `ak_admin`):
- `GET /api/admin/status` – `{ passwordSet, loggedIn }`
- `POST /api/admin/setup { password }`, `POST /api/admin/login { password }`, `POST /api/admin/logout`, `POST /api/admin/password { current, next }`
- `GET|PUT /api/admin/questions`
- `GET|PUT /api/admin/settings`, `GET /api/admin/models?host=&port=`
- `POST /api/admin/background` (multipart), `DELETE /api/admin/background`
- `GET /api/admin/users`, `POST /api/admin/users/:id/reset`, `PUT /api/admin/users/:id/unlock-all { unlockAll }`, `DELETE /api/admin/users/:id`

## 9. Configuration (environment)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3024` | HTTP port inside the container |
| `DATA_DIR` | `/data` | Data directory |
| `TZ` | `Europe/Berlin` | Container timezone |
| `FAKE_DATE` | – | Override today's date for testing |

## 10. Build and deployment

- `Dockerfile`: multi-stage build on `node:24-alpine` (typecheck, build web and server, production dependencies only), `VOLUME /data`, `EXPOSE 3024`, healthcheck on `/api/health`.
- `docker-entrypoint.sh`: starts as root, hands `/data` to the `node` user (so any bind-mounted host directory works) and then runs the app as `node` via `su-exec`.
- `docker-compose.yml`: image `ghcr.io/${GH_OWNER}/adventskalender:latest`, volume `./data:/data`, `extra_hosts: host.docker.internal:host-gateway`, port `${BIND_ADDRESS:-0.0.0.0}:${PORT:-3024}:3024` (reachable from outside by default; set `BIND_ADDRESS=127.0.0.1` in `.env` to allow only local access), `restart: unless-stopped`.
- GitHub workflow `.github/workflows/docker.yml`: on push to `main` (and manual trigger), builds for `linux/amd64` and `linux/arm64` and pushes **only** `ghcr.io/<owner>/adventskalender:latest`. No versions, no releases.
- Repository: [github.com/ralf31337/adventskalender](https://github.com/ralf31337/adventskalender) (public), image `ghcr.io/ralf31337/adventskalender:latest`.

## 11. Install / update script

```bash
curl -fsSL https://raw.githubusercontent.com/ralf31337/adventskalender/main/install.sh | bash
```

- Installs into the **current directory**.
- Checks that `docker` and `docker compose` are available.
- Creates `data/`, writes/refreshes `docker-compose.yml`, creates `.env` only if missing (`GH_OWNER`, `PORT=3024`, `BIND_ADDRESS=0.0.0.0`, `TZ=Europe/Berlin`).
- Runs `docker compose pull && docker compose up -d`.
- Re-running updates to the latest image and keeps `.env` and `data/`.
- Prints the URL and reminds to open `/admin` to set the password.
- `GH_OWNER` can be passed as an environment variable; the default is set at the top of the script.

## 12. Project layout

| Path | Content |
|---|---|
| `server/src/index.ts` | Fastify setup, plugins, static files, SPA fallback |
| `server/src/config.ts` | Environment configuration |
| `server/src/store.ts` | JSON store, seeding, secret, users, background files |
| `server/src/auth.ts` | User and admin cookies, scrypt password hashing |
| `server/src/calendar.ts` | Date and unlock logic (Europe/Berlin, `FAKE_DATE`) |
| `server/src/ollama.ts` | Ollama client, default persona, system prompt, answer normalisation |
| `server/src/defaults.ts` | Seed questions |
| `server/src/routes/user.ts`, `routes/admin.ts` | HTTP API |
| `web/src/user/` | Login, calendar grid, door chat |
| `web/src/admin/` | Password gate, questions, AI settings, background, users, password change |
| `web/src/components/` | Falling snow, snowflake burst |
| `shared/types.ts` | Types shared by server and web |

Development without Docker (Node 24): `npm install`, then `npm run dev:server` (data in `./data`) and `npm run dev:web` (Vite on port 5173, proxies `/api` to 3024).

## 13. Ollama connectivity

- From the container, the host's Ollama is reached via `host.docker.internal` (mapped to the host gateway in compose).
- On Linux, Ollama must listen on all interfaces: `OLLAMA_HOST=0.0.0.0`.
