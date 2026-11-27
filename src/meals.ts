import data from "./meals.json" with { type: "json" };

// Tags describe the featured ingredients and style of the suggested dish.
const menu = data.menu.map((m) => ({ ...m, tags: m.tags.split(" ") }));
const aliases: Record<string, string[]> = data.aliases;

const terms = new Map<string, string>();
for (const dish of menu) {
  for (const tag of [dish.cuisine, dish.name, ...dish.tags]) {
    terms.set(tag.replace(/\s/g, ""), tag);
    for (const alias of aliases[tag] ?? [])
      terms.set(alias.replace(/\s/g, ""), tag);
  }
}
// Match longer names first so "돼지고기" does not also exclude all "고기".
const words = [...terms.keys()].sort((a, b) => b.length - a.length);
const vocabulary = new RegExp(
  words.map((word) => [...word].join("\\s*")).join("|"),
  "g",
);
const particle =
  /^(?:은|는|이|가|을|를|도|만|이나|이랑|랑|하고|과|와|말고|빼고|류|요리|종류)*(?:[^가-힣]|$)/;

export function mealKeywords(value: string) {
  return value
    .normalize("NFKC")
    .split(/[,，、/·;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const cuisines = [...new Set(menu.map((m) => m.cuisine))];

// `want` keeps only those cuisines; empty means any cuisine.
export function recommendMeals(preferences: string[], want: string[] = []) {
  const excluded = new Set<string>();
  const unrecognized = new Set<string>();
  for (const value of preferences) {
    for (const phrase of mealKeywords(value)) {
      let found = false;
      for (const match of phrase.matchAll(vocabulary)) {
        const word = match[0].replace(/\s/g, "");
        if (word.length === 1) {
          const before = phrase.slice(0, match.index);
          const after = phrase.slice(match.index + match[0].length);
          if (/[가-힣]$/.test(before) || !particle.test(after)) continue;
        }
        excluded.add(terms.get(word)!);
        found = true;
      }
      if (!found) unrecognized.add(phrase);
    }
  }
  const meals = menu.filter(
    (dish) =>
      (!want.length || want.includes(dish.cuisine)) &&
      [dish.name, dish.cuisine, ...dish.tags].every(
        (tag) => !excluded.has(tag),
      ),
  );
  return { meals, unrecognized: [...unrecognized] };
}

export const minChoices = 2;
export const maxChoices = 8;

function shuffle<T>(values: T[]) {
  const shuffled = [...values];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function drawMealOptions(
  names: string[],
  count: number,
  previous: string[] = [],
) {
  const former = new Set(previous);
  return [
    ...shuffle(names.filter((n) => !former.has(n))),
    ...shuffle(names.filter((n) => former.has(n))),
  ].slice(0, count);
}

// Keep the pointer inside the winning wedge even for a stop close to its edge.
export function wheelLanding(
  start: number,
  index: number,
  count: number,
  position = Math.random(),
) {
  const slice = 360 / count;
  const offset = (position - 0.5) * 0.96 * slice;
  const rest = (720 - index * slice - offset) % 360;
  return { rest, end: start + 1080 + ((rest - start + 360) % 360) };
}

// Each row holds the left lane of a crossing, or null for a straight descent.
type LadderRow = number | null;

export function makeLadder(options: string[], previous: LadderRow[] = []) {
  if (options.length === 2) {
    const previousCount = previous.filter((lane) => lane !== null).length;
    const counts = [2, 3, 4, 5].filter((count) => count !== previousCount);
    const count = counts[Math.floor(Math.random() * counts.length)];
    const rows = Array.from({ length: 9 }, (_, i) => (i < count ? 0 : null));
    return { rungs: shuffle(rows), exits: shuffle(options) };
  }
  const gaps = options.slice(1).map((_, i) => i);
  const extra = options.map(() => Math.floor(Math.random() * gaps.length));
  return { rungs: shuffle([...gaps, ...extra]), exits: shuffle(options) };
}

export function traceLadder(rungs: LadderRow[], start: number) {
  let lane = start;
  const path = [{ lane, row: 0 }];
  rungs.forEach((left, i) => {
    const row = i + 1;
    path.push({ lane, row });
    if (left !== null && (left === lane || left + 1 === lane)) {
      lane = lane === left ? lane + 1 : lane - 1;
      path.push({ lane, row });
    }
  });
  return [...path, { row: rungs.length + 1, lane }];
}
