# Pad

How a thumb on a key becomes input, shared by the gamepad on the phone and the pad on the [dev app](../../apps/dev/README.md): words and boundaries: [glossary](../../GLOSSARY.md), [architecture](../../ARCHITECTURE.md).

## Features

- **Same feel.** As a developer I want the dev page to read a drag as the phone does so that what I test alone is what players get.

## Architecture

| Module        | Does                                                                   |
| ------------- | ---------------------------------------------------------------------- |
| `stick.ts`    | A drag as a stick or aim value: rim, dead zone, and throttled sending. |
| `throttle.ts` | At most one call per interval, carrying the latest value.              |

## Glossary

| Term      | Meaning                                                     |
| --------- | ----------------------------------------------------------- |
| **Point** | `{ x, y }`: a place on the screen, or a stick or aim value. |
