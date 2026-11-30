import type { Letter, Space } from "./data";

export function letterText(letter: Letter, author: string) {
  return [letter.title, letter.body ?? "", author].join(" ").toLowerCase();
}

// Only the active search holds the index. A rejected load can be retried.
export function privateLetterSearch(load: () => Promise<Space>) {
  let pending: Promise<{ id: string; text: string }[]> | undefined;
  return async (query: string) => {
    pending ??= load()
      .then((state) => {
        const names = new Map(state.members.map((m) => [m.id, m.name]));
        return state.letters.map((l) => ({
          id: l.id,
          text: letterText(l, names.get(l.author) ?? ""),
        }));
      })
      .catch((error) => {
        pending = undefined;
        throw error;
      });
    const words = query.trim().toLowerCase().split(/\s+/);
    return (await pending)
      .filter((l) => words.every((w) => l.text.includes(w)))
      .map((l) => l.id);
  };
}
