import postgres from "postgres";
import { createHash } from "node:crypto";

export function supabasePhotos(url, key) {
  if (!url || !key || new URL(url).protocol !== "https:")
    throw Error("Supabase HTTPS 주소와 서버 키를 확인해 주세요.");
  const root = new URL("/storage/v1/object/", url);
  async function call(path, method, body, headers = {}) {
    const response = await fetch(new URL(path, root), {
      method,
      body,
      signal: AbortSignal.timeout(20000),
      headers: {
        apikey: key,
        ...(key.startsWith("eyJ") && { Authorization: "Bearer " + key }),
        ...headers,
      },
    });
    if (!response.ok) {
      if (method === "DELETE") {
        if (response.status === 404) return response;
        const failure = await response
          .clone()
          .json()
          .catch(() => null);
        if (
          Number(failure?.statusCode) === 404 ||
          failure?.code === "NoSuchKey"
        )
          return response;
      }
      throw Error("사진 저장소에 연결하지 못했어요. HTTP " + response.status);
    }
    return response;
  }
  return {
    async upload(room, author, request, bytes, mime) {
      const hash = createHash("sha256")
        .update(JSON.stringify([author, request]))
        .update(bytes)
        .digest("hex");
      const object = room + "/" + hash;
      await call("behappy-photos/" + object, "POST", bytes, {
        "Content-Type": mime,
        "x-upsert": "true",
      });
      return object;
    },
    async read(object) {
      return Buffer.from(
        await (
          await call("authenticated/behappy-photos/" + object, "GET")
        ).arrayBuffer(),
      );
    },
    async remove(object) {
      await call("behappy-photos/" + object, "DELETE");
    },
  };
}

const columnNames = Object.fromEntries(
  [
    "createdAt",
    "dateId",
    "opensOn",
    "openedAt",
    "readAt",
    "replyTo",
    "retryAfterMs",
  ].map((s) => [s.toLowerCase(), s]),
);
export function postgresQueries(query, files) {
  async function execute(sql, args) {
    let index = 0;
    return query(
      sql.replace(/\?/g, () => "$" + ++index),
      args,
    );
  }
  async function all(sql, ...args) {
    const result = await execute(sql, args);
    return result.rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([key, value]) => [
          columnNames[key] || key,
          key === "n" ? Number(value) : value,
        ]),
      ),
    );
  }
  return {
    files,
    all,
    get: async (sql, ...args) => (await all(sql, ...args))[0],
    run: async (sql, ...args) => ({
      changes: (await execute(sql, args)).count,
    }),
  };
}

export function postgresStore(
  url,
  files,
  sql = postgres(url, {
    ssl: "verify-full",
    prepare: false,
    max: 3,
    onnotice() {},
  }),
) {
  return {
    transaction(action) {
      return sql.begin(async (tx) => {
        await tx.unsafe("SET LOCAL search_path TO behappy");
        // This two-person installation serializes check-and-write operations across restarts and overlapping deployments.
        await tx.unsafe("SELECT pg_advisory_xact_lock(4318, 1)");
        return action(
          postgresQueries(async (statement, params) => {
            const rows = await tx.unsafe(statement, params);
            return { rows, count: rows.count };
          }, files),
        );
      });
    },
    close: () => sql.end(),
  };
}
