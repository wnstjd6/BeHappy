// The staging file survives an interruption between replacing the old file
// and moving the new one. Both copies belong to the same member and composer.
type DraftFile<F> = {
  readonly exists: boolean;
  textSync(): string;
  write(contents: string): void;
  moveSync(target: F, options: { overwrite: boolean }): void;
  delete(): void;
};

export function draftKey(member: string, kind: string) {
  return (
    "behappy-letter-" +
    encodeURIComponent(member) +
    "-" +
    encodeURIComponent(kind)
  );
}

export function draftFiles<F extends DraftFile<F>>(file: (name: string) => F) {
  function copies(key: string) {
    return [file(key + ".json"), file(key + ".next")];
  }
  return {
    has(key: string) {
      return copies(key).some((copy) => copy.exists);
    },
    read<T>(key: string): T | null {
      for (const copy of copies(key)) {
        if (!copy.exists) continue;
        try {
          return JSON.parse(copy.textSync()) as T;
        } catch {
          // Try the other copy if a write was interrupted.
        }
      }
      return null;
    },
    save(key: string, value: unknown) {
      const [target, next] = copies(key);
      next.write(JSON.stringify(value));
      next.moveSync(target, { overwrite: true });
    },
    remove(key: string) {
      const [target, next] = copies(key);
      if (next.exists) next.delete();
      if (target.exists) target.delete();
    },
  };
}
