# Features

What the whole system does for the people on the couch: features that need the launcher and the phones together. Features of one app are in its README, features of a game in that game's README (see the map in [ARCHITECTURE.md](ARCHITECTURE.md#where-things-are-written)).

- **Join by QR.** As a player I want to scan the QR code on the launcher so that my phone opens the gamepad with the host code pre-filled.
- **Join by code.** As a player I want to type the host code on the gamepad so that I can join when I can't scan the QR.
- **Enter name.** As a player I want to enter my name when joining so that others see who I am on the launcher and in the summary.
- **Leader is first.** As the first player to join I want to become the leader so that someone is clearly in charge of the launcher; when I leave, the next player becomes leader.
- **Leader drives the launcher with the D-pad.** As the leader I want my phone to show a D-pad with A/B so that I can pick games and confirm from the couch.
- **Start game.** As the leader I want to press A on a highlighted game once enough players have joined so that it begins on every playing phone.
- **Quit game.** As the leader I want a Quit button with confirmation during any game so that I can stop a game and return to Home.
- **One room per evening.** As a player I want to stay connected across games so that nobody rescans between rounds.
- **Rejoin by name.** As a player whose phone dropped or fell asleep during a game I want it to join again by itself, or to join from any phone with the same name, so that I get my slot back. A name that is in goes to the phone that joined last.
- **Leaving frees the slot.** As a player who leaves between games I want my slot freed (and leadership passed on if I was the leader) so that others can join or play.
- **Overflow players wait.** As a player beyond a game's `maxPlayers` I want to see "Waiting for the next game" so that I know I'm not playing this round.
- **Player colours.** As a player I want my own colour in the lobby and in every game so that I can spot myself at a glance; I keep it all evening and get it back if I rejoin.
- **Toast on connection errors.** As a player or host I want a toast when connecting fails so that I know to retry or check the network.
- **Version tag.** As a player or host I want a small version number in the bottom-right corner of the launcher and the gamepad so that I can check every screen runs the latest deploy and nothing is cached.
