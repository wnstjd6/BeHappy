import data from "./meals.json" with { type: "json" };

// Tags describe the featured ingredients and style of the suggested dish.
const menu = data.menu.map((m) => ({ ...m, tags: m.tags.split(" ") }));
const aliases: Record<string, string[]> = data.aliases;

const terms = new Map<string, string>();
for (const dish of menu) {
  for (const tag of [dish.cuisine, dish.name, ...dish.tags]) {
    terms.set(tag.replace(/\s/g, ""), tag);
    for (const alias of aliases[tag] ?? []) terms.set(alias.replace(/\s/g, ""), tag);
  }
}
// Match longer names first so "돼지고기" does not also exclude all "고기".
const words = [...terms.keys()].sort((a, b) => b.length - a.length);
const vocabulary = new RegExp(words.map((word) => [...word].join("\\s*")).join("|"), "g");
const particle = /^(?:은|는|이|가|을|를|도|만|이나|이랑|랑|하고|과|와|말고|빼고|류|요리|종류)*(?:[^가-힣]|$)/;

export function mealKeywords(value: string) {
  return value.normalize("NFKC").split(/[,，、/·;\n]+/).map((s) => s.trim()).filter(Boolean);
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
      [dish.name, dish.cuisine, ...dish.tags].every((tag) => !excluded.has(tag)),
  );
  return { meals, unrecognized: [...unrecognized] };
}
