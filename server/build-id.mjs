import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

// Capture the compiled API at startup so rebuilding on disk cannot relabel a running process.
const directory = new URL("./", import.meta.url);
const hash = createHash("sha256");
for (const name of readdirSync(directory)
  .filter((n) => /\.(?:js|mjs|json)$/.test(n))
  .sort()) {
  hash
    .update(name)
    .update("\0")
    .update(readFileSync(new URL(name, directory)))
    .update("\0");
}
export const buildId = hash.digest("hex").slice(0, 20);
