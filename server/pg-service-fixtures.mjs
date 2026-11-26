// The CI PostgreSQL job runs the same service contract as the local SQLite suite.
// Each in-memory fixture owns a database. A disk fixture keeps its database on reopen.
import postgres from "postgres";
import { after } from "node:test";
import { readFile } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import { createService } from "./service.mjs";
import { postgresStore } from "./store-postgres.mjs";

export function postgresServiceFixtures(connection) {
  const admin = postgres(connection, { max: 1, onnotice() {} });
  const schema = readFile(
    new URL("./postgres-schema.sql", import.meta.url),
    "utf8",
  );
  const databases = new Map();
  after(async () => {
    try {
      for (const { name } of databases.values())
        await admin.unsafe("DROP DATABASE IF EXISTS " + name + " WITH (FORCE)");
    } finally {
      await admin.end();
    }
  });
  return function fixture(file, ...args) {
    const key = file === ":memory:" ? randomUUID() : file;
    if (!databases.has(key)) {
      const name = "behappy_test_" + randomUUID().replaceAll("-", "");
      const url = new URL(connection);
      url.pathname = "/" + name;
      const objects = new Map();
      const files = {
        async upload(room, author, request, bytes) {
          const object =
            room +
            "/" +
            createHash("sha256")
              .update(JSON.stringify([author, request]))
              .update(bytes)
              .digest("hex");
          objects.set(object, bytes);
          return object;
        },
        async read(object) {
          return objects.get(object);
        },
        async remove(object) {
          objects.delete(object);
        },
      };
      const initialized = (async () => {
        await admin.unsafe("CREATE DATABASE " + name);
        const client = postgres(url.href, { max: 1, onnotice() {} });
        try {
          const ddl = await schema;
          await client.begin((tx) => tx.unsafe(ddl).simple());
        } finally {
          await client.end();
        }
      })();
      databases.set(key, { name, url: url.href, files, initialized });
    }
    const { url, files, initialized } = databases.get(key);
    const ready = initialized.then(() =>
      createService(
        postgresStore(
          url,
          files,
          postgres(url, { max: 2, prepare: false, onnotice() {} }),
        ),
        ...args,
      ),
    );
    return {
      handle: async (...params) => (await ready).handle(...params),
      tick: async () => (await ready).tick(),
      close: async () => (await ready).close(),
    };
  };
}
