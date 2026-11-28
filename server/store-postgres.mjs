import postgres from "postgres";
import { createHash } from "node:crypto";
import { getCACertificates } from "node:tls";
import supabaseCA from "./supabase-ca.json" with { type: "json" };

export function databaseTLS(url) {
  const { hostname } = new URL(url);
  if (
    hostname.endsWith(".pooler.supabase.com") ||
    /^db\.[a-z0-9]+\.supabase\.co$/.test(hostname)
  )
    return {
      rejectUnauthorized: true,
      ca: [...getCACertificates("default"), supabaseCA.pem],
    };
  return "verify-full";
}

export function runtimeDatabaseUrl(value) {
  const url = new URL(value);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !/^behappy_runtime(?:\.[a-z0-9]+)?$/.test(url.username) ||
    ["user", "username", "role", "options", "ssl"].some(k => url.searchParams.has(k)) ||
    url.searchParams
      .getAll("sslmode")
      .some((v) => !["require", "verify-ca", "verify-full"].includes(v))
  )
    throw Error("BeHappy 전용 DB 계정으로 연결해 주세요.");
  return value;
}

// The runtime signs in as a dedicated Storage user. Its JWT is constrained by
// the bucket's RLS policies. Project admin keys are only used by manage-cloud.
export function runtimePhotos(url, publishableKey, email, password) {
  if (
    !publishableKey?.startsWith("sb_publishable_") ||
    email !== "storage-bot@behappy.invalid" ||
    !password
  )
    throw Error("사진 저장소 전용 계정 설정을 확인해 주세요.");
  let session;
  let signingIn;
  async function signIn() {
    const response = await fetch(
      new URL("/auth/v1/token?grant_type=password", url),
      {
        method: "POST",
        redirect: "error",
        headers: { apikey: publishableKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!response.ok)
      throw Error("사진 저장소 전용 계정에 로그인하지 못했어요.");
    const data = await response.json();
    if (!data.access_token || !(data.expires_in > 0))
      throw Error("사진 저장소 인증 응답을 확인해 주세요.");
    session = {
      token: data.access_token,
      expires: Date.now() + data.expires_in * 1000,
    };
    return session.token;
  }
  return supabasePhotos(url, publishableKey, async () => {
    if (session && session.expires > Date.now() + 60000) return session.token;
    signingIn ??= signIn().finally(() => {
      signingIn = undefined;
    });
    return signingIn;
  });
}

export function supabasePhotos(url, key, accessToken) {
  if (!url || !key || new URL(url).protocol !== "https:")
    throw Error("Supabase HTTPS 주소와 서버 키를 확인해 주세요.");
  const root = new URL("/storage/v1/object/", url);
  async function call(path, method, body, headers = {}) {
    const token = accessToken
      ? await accessToken()
      : key.startsWith("eyJ")
        ? key
        : null;
    const response = await fetch(new URL(path, root), {
      method,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: {
        apikey: key,
        ...(token && { Authorization: "Bearer " + token }),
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
    async checkAccess() {
      const response = await call(
        "list/behappy-photos",
        "POST",
        JSON.stringify({ prefix: ".behappy-readiness/", limit: 1 }),
        { "Content-Type": "application/json" },
      );
      await response.arrayBuffer();
    },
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
    bindMember: (member, room) =>
      execute(
        "SELECT set_config('behappy.member_id', ?, true), set_config('behappy.room_id', ?, true)",
        [member, room],
      ),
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
    ssl: databaseTLS(url),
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
