import type { SumoMatch } from "./match.ts";
import type { Stats } from "./sumo.ts";

export interface Award {
  title: string;
  id: string;
}

const MAX = 3;

/** Every title and what it counts, the most telling first. */
const TITLES: ReadonlyArray<{ title: string; score: (s: Stats, wins: number) => number }> = [
  { title: "Human Bulldozer", score: (s) => s.knockouts },
  { title: "Drum Solo", score: (s) => s.drums },
  { title: "Gravity Tester", score: (s) => s.selfOuts },
  { title: "Immovable Object", score: (s) => s.blocked },
  { title: "Snack Collector", score: (s) => s.pickups },
  // Won rounds without ever knocking anyone out.
  { title: "Peaceful Champion", score: (s, wins) => (s.knockouts === 0 ? wins : 0) },
];

/** At most three titles, only for something done, spread over as many wrestlers as possible. */
export function awards(match: SumoMatch): Array<Award> {
  const earned = TITLES.flatMap(({ title, score }) => {
    const scores = match.wrestlers.map((w) => score(match.stats.get(w.id)!, match.wins.get(w.id)!));
    const best = Math.max(...scores);
    const holders = match.wrestlers.filter((_, i) => scores[i] === best).map((w) => w.id);
    return best > 0 ? [{ title, holders }] : [];
  });

  /** Whom each title goes to; one each at first. */
  const given = new Map<string, string>();
  /** Gives `award` to a holder without one, moving another title to its next holder if needed. */
  const place = (award: (typeof earned)[number], tried: Set<string>): boolean => {
    for (const id of award.holders) {
      if (tried.has(id)) {
        continue;
      }
      tried.add(id);
      const other = earned.find((a) => given.get(a.title) === id);
      if (!other || place(other, tried)) {
        given.set(award.title, id);
        return true;
      }
    }
    return false;
  };
  for (const award of earned) {
    if (given.size < MAX) {
      place(award, new Set());
    }
  }
  // Fewer people than titles: the rest go to whoever earned them.
  for (const { title, holders } of earned) {
    if (given.size < MAX && !given.has(title)) {
      given.set(title, holders[0]);
    }
  }
  return earned.flatMap(({ title }) =>
    given.has(title) ? [{ title, id: given.get(title)! }] : [],
  );
}
