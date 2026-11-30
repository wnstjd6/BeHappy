import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createCipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { verifyRestoredContent } from "./verify-restored-content.mjs";

test("restored letter and photo both decrypt and damaged or missing copies fail", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "behappy-restore-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const key = randomBytes(32);
  const room = randomUUID(),
    letter = randomUUID(),
    photo = randomUUID();
  const object = room + "/" + randomBytes(32).toString("hex");
  mkdirSync(join(root, room));
  const file = join(root, object);
  function seal(bytes, field) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(Buffer.from(JSON.stringify(["BeHappy", 1, room, field])));
    return Buffer.concat([
      nonce,
      cipher.update(bytes),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
  }
  const body =
    "bh1." +
    seal(Buffer.from("복원 테스트"), letter + "/body").toString("base64");
  const image = await sharp({
    create: { width: 3, height: 2, channels: 3, background: "green" },
  })
    .png()
    .toBuffer();
  const encrypted = seal(image, photo + "/photo");
  writeFileSync(file, encrypted);
  const sample = {
    room,
    letter: { id: letter, body },
    photo: { id: photo, object_key: object },
  };
  await verifyRestoredContent(sample, root, key);
  await assert.rejects(verifyRestoredContent(sample, root, randomBytes(32)));
  if (process.env.BEHAPPY_DRILL_CONTAINER) {
    // Dedicated CI database. Restore the dump in a second, network-isolated container.
    const container = process.env.BEHAPPY_DRILL_CONTAINER;
    const db = "restore_" + randomBytes(8).toString("hex");
    const exec = (args, options) =>
      execFileSync("docker", ["exec", "-i", container, ...args], options);
    exec(["createdb", "-U", "postgres", db]);
    try {
      const ddl = readFileSync(
        new URL("./postgres-schema.sql", import.meta.url),
        "utf8",
      );
      const hash = createHash("sha256").update(key).digest("hex");
      exec(
        ["psql", "-qX", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", db],
        {
          input: `BEGIN; ${ddl}
        INSERT INTO rooms(id,since,zone,room_key_hash) VALUES ('${room}','2026-01-01','Asia/Seoul','${hash}');
        INSERT INTO letters(id,room,author,body,opensOn,createdAt,request,private_preview) VALUES ('${letter}','${room}','a','${body}','2026-01-01','2026-01-01','l','sealed');
        INSERT INTO photos(id,room,author,day,createdAt,caption,place,saved,object_key,mime,request) VALUES ('${photo}','${room}','a','2026-01-01','2026-01-01','','',0,'${object}','application/vnd.behappy.encrypted','p');
        COMMIT;`,
        },
      );
      const dump = join(root, "restore.dump");
      writeFileSync(
        dump,
        exec([
          "pg_dump",
          "-U",
          "postgres",
          "-Fc",
          "--schema=behappy",
          "--no-owner",
          db,
        ]),
      );
      const output = execFileSync(
        "bash",
        [
          fileURLToPath(
            new URL("../scripts/restore-drill.sh", import.meta.url),
          ),
          dump,
          root,
        ],
        { input: key.toString("base64"), encoding: "utf8" },
      );
      assert.match(output, /편지 한 통과 사진 한 장/);
      assert.ok(!output.includes(key.toString("base64")));
    } finally {
      exec(["dropdb", "-U", "postgres", db]);
    }
  }
  encrypted[18] ^= 1;
  writeFileSync(file, encrypted);
  await assert.rejects(verifyRestoredContent(sample, root, key));
  rmSync(file);
  await assert.rejects(verifyRestoredContent(sample, root, key));
});
