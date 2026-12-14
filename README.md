# couch-games

Couch party games: a launcher on a laptop/TV, phones as gamepads (WebRTC via PeerJS). First game: tilt-controlled Pong.

See `GLOSSARY.md`, `ARCHITECTURE.md`, `FEATURES.md`.

## Run

```bash
npm install
npm run dev          # launcher at http://localhost:5173/couch-games/
npx vp run -r build  # build everything
npx vp check         # format, lint, types
npm run ready        # check + tests + build
```

Tilt needs HTTPS on phones; production (GitHub Pages) is HTTPS.

### On your LAN

`npm run dev`, then open `https://<your-lan-ip>:5173/couch-games/` on the laptop. Phones scan the QR code and accept the self-signed certificate warning once.

Joining uses the public PeerJS server, so internet access is needed to join; gameplay itself is direct over Wi-Fi.

## Tests

```bash
npx vp run -r test   # unit tests
npx vp check         # format, lint, types
```

## Deploy

Push to `main`: `.github/workflows/pages.yml` checks, tests, builds and publishes (`npm run build:pages`). One-time setup: Settings → Pages → Source: GitHub Actions. The site is served at `https://<user>.github.io/couch-games/` (gamepad at `/couch-games/gamepad/`).
