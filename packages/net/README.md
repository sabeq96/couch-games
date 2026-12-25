# Net

The connection between the launcher and the phones: a PeerJS transport and the messages on it. It carries messages about rooms, menus and games but holds no rules about them. Shared words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

## Architecture

`createHost()` opens a host under a fresh host code; `joinHost(code)` connects a phone to it. Both sides then send and receive plain messages.

WebRTC data connections go through the public PeerJS signaling server only to connect: no TURN and no backend. The host's PeerJS ID is `couch-games-<CODE>`, the code taken from the alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. If the signaling server drops the host, it reconnects with growing waits so that new phones can still join.

A device that sleeps loses its connection, so both apps call `stayAwake()` as they start: it keeps the screen on while the page is open and in view.

### Inputs

A stick sends about 60 times a second, and on Wi-Fi some packets get lost. On an ordered connection one lost packet holds back all that follow it, so the players feel a stuck stick. Inputs therefore have a data channel of their own that does not wait for lost packets (`QUICK_CHANNEL`), and `inputs.ts` makes up for the losses: inputs are numbered, every packet carries the last few again, and the host takes each number once, in order. What must not get lost, such as a button, also goes over the ordered connection, as does everything if the quick channel does not open.

### Messages

JSON, one discriminated union per direction (`protocol.ts`).

| Direction     | Message   | Payload                         | Meaning                                                                                                                                               |
| ------------- | --------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| phone -> host | `join`    | `{ name }`                      | Asks to enter the room, or whether the phone is still in. Answered with `welcome` or `error`.                                                         |
| phone -> host | `inputs`  | `{ inputs: [number, data][] }`  | The latest inputs with their numbers: something was pressed or moved. The host hands each on as `input` with `{ data }`, which is not looked at here. |
| phone -> host | `quit`    | none                            | Asks to stop the running game.                                                                                                                        |
| host -> phone | `welcome` | `{ playerId }`                  | The phone is in.                                                                                                                                      |
| host -> phone | `room`    | `{ players, leaderId, inGame }` | Who is in the room, who leads, and whether a game runs.                                                                                               |
| host -> phone | `layout`  | `{ layout }`                    | The controls to show; `null` is the waiting screen.                                                                                                   |
| host -> phone | `error`   | `{ message }`                   | The phone is not in, or no longer, and why.                                                                                                           |
