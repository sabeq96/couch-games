# Net

The connection between the launcher and the phones: a PeerJS transport and the messages on it. It carries messages about rooms, menus and games but holds no rules about them. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

## Architecture

`createHost()` opens a host under a fresh host code; `joinHost(code)` connects a phone to it. Both sides then send and receive plain messages.

WebRTC data connections go through the public PeerJS signaling server only to connect: no TURN and no backend. The host's PeerJS ID is `couch-games-<CODE>`, the code taken from the alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. If the signaling server drops the host, it reconnects with growing waits so that new phones can still join.

### Messages

JSON, one discriminated union per direction (`protocol.ts`).

| Direction     | Message   | Payload                         | Meaning                                                       |
| ------------- | --------- | ------------------------------- | ------------------------------------------------------------- |
| phone -> host | `join`    | `{ name }`                      | Asks to enter the room. Answered with `welcome` or `error`.   |
| phone -> host | `input`   | `{ data }`                      | Something was pressed or moved. `data` is not looked at here. |
| phone -> host | `quit`    | none                            | Asks to stop the running game.                                |
| host -> phone | `welcome` | `{ playerId }`                  | The phone is in.                                              |
| host -> phone | `room`    | `{ players, leaderId, inGame }` | Who is in the room, who leads, and whether a game runs.       |
| host -> phone | `layout`  | `{ layout }`                    | The controls to show; `null` is the waiting screen.           |
| host -> phone | `error`   | `{ message }`                   | The join was refused, and why.                                |
