// Input takes two ways from the phone to the host. The quick one may lose or swap packets but never
// waits for a lost one, as the sure one does: over Wi-Fi that wait is felt as lag. So every packet
// carries the last few inputs, numbered, and the host takes from it only what it has not had.

/** The last few inputs, oldest first, each with its number. */
export type Inputs = Array<[number, unknown]>;

/** Inputs a packet carries: more than anyone presses while the Wi-Fi hiccups. */
const KEEP = 16;
/** ms after the last input at which it is said again, and at which it also goes the sure way. */
const AGAIN = [15, 40, 80];
const SETTLED = 120;

/**
 * Sends inputs by both ways. An input with a `latest` replaces the one before it of that name, like
 * the places of a stick; any other, like a press, always arrives.
 */
export function inputSender(quick: (inputs: Inputs) => void, sure: (inputs: Inputs) => void) {
  let count = 0;
  let recent: Array<{ entry: Inputs[number]; latest?: string }> = [];
  let timers: Array<ReturnType<typeof setTimeout>> = [];
  const packet = (): Inputs => recent.map(({ entry }) => entry);

  return (data: unknown, latest?: string): void => {
    recent = recent.filter((r) => latest === undefined || r.latest !== latest);
    recent.push({ entry: [++count, data], latest });
    recent = recent.slice(-KEEP);
    quick(packet());
    if (latest === undefined) {
      sure(packet());
    }
    timers.forEach(clearTimeout);
    timers = AGAIN.map((ms) => setTimeout(() => quick(packet()), ms));
    timers.push(setTimeout(() => sure(packet()), SETTLED));
  };
}

/** Hands on every input once and in order, whichever way it came first. */
export function inputReceiver(take: (data: unknown) => void) {
  let last = 0;
  return (inputs: Inputs): void => {
    for (const [number, data] of inputs) {
      if (number > last) {
        last = number;
        take(data);
      }
    }
  };
}
