# couch-games

Couch party games: a launcher on a laptop/TV, phones as gamepads (WebRTC via PeerJS).

## Find your way

- [ARCHITECTURE.md](ARCHITECTURE.md): the workspaces, their boundaries, and where each kind of thing is written.
- [FEATURES.md](FEATURES.md) and [GLOSSARY.md](GLOSSARY.md): what the whole system does and the words it uses.
- [Launcher](apps/launcher/README.md), [gamepad](apps/gamepad/README.md), [dev](apps/dev/README.md), [net](packages/net/README.md) and [games](packages/games/README.md): each workspace, with a README per game.

## Run

```bash
npm install
npm run dev          # launcher at https://localhost:5173/couch-games/, dev page at /couch-games/dev/
npx vp run -r build  # build everything
npx vp check         # format, lint, types
npx vp run -r test   # unit tests
npm run ready        # check + tests + build
```

Keeping the screen awake needs HTTPS on phones; production (GitHub Pages) is HTTPS.

### On your LAN

`npm run dev`, then open `https://<your-lan-ip>:5173/couch-games/` on the laptop. Phones scan the QR code and accept the self-signed certificate warning once.

Joining uses the public PeerJS server, so internet access is needed to join; gameplay itself is direct over Wi-Fi.

## Deploy

Push to `main`: `.github/workflows/pages.yml` checks, tests, builds and publishes (`npm run build:pages`). One-time setup: Settings → Pages → Source: GitHub Actions. The site is served at `https://<user>.github.io/couch-games/` (gamepad at `/couch-games/gamepad/`, dev page at `/couch-games/dev/`).
