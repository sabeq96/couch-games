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
