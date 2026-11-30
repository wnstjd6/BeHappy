// The key is supplied on stdin. Neither plaintext nor the key goes to PostgreSQL.
import { createHash, createDecipheriv } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

export async function verifyRestoredContent(sample, root, key) {
  if (!sample?.letter || !sample?.photo)
    throw Error("이 열쇠로 확인할 수 있는 편지와 사진이 모두 필요해요.");
  const { room, letter, photo } = sample;
  if (
    !/^[0-9a-f-]{36}$/.test(room) ||
    !photo.object_key.startsWith(room + "/") ||
    !/^[a-f0-9]{64}$/.test(photo.object_key.slice(room.length + 1))
  )
    throw Error("사진 파일 경로를 확인해 주세요.");
  const base = realpathSync(root);
  const file = realpathSync(resolve(base, photo.object_key));
  if (!file.startsWith(base + sep))
    throw Error("사진이 백업 폴더 밖에 있어요.");
  function open(box, field) {
    const cipher = createDecipheriv("aes-256-gcm", key, box.subarray(0, 12));
    cipher.setAAD(Buffer.from(JSON.stringify(["BeHappy", 1, room, field])));
    cipher.setAuthTag(box.subarray(-16));
    return Buffer.concat([
      cipher.update(box.subarray(12, -16)),
      cipher.final(),
    ]);
  }
  const contents = open(
    Buffer.from(letter.body.slice(4), "base64"),
    letter.id + "/body",
  );
  new TextDecoder("utf-8", { fatal: true }).decode(contents);
  const image = open(readFileSync(file), photo.id + "/photo");
  await sharp(image, { limitInputPixels: 64000000 })
    .resize(1, 1)
    .raw()
    .toBuffer();
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const key = Buffer.from(readFileSync(0, "utf8").trim(), "base64");
    if (key.length !== 32) throw Error();
    const fingerprint = createHash("sha256").update(key).digest("hex");
    const sql = `
      SELECT json_build_object('room',r.id,
        'letter',(SELECT json_build_object('id',id,'body',body) FROM behappy.letters
                  WHERE room=r.id AND private_preview<>'' AND body LIKE 'bh1.%' ORDER BY createdAt DESC LIMIT 1),
        'photo',(SELECT json_build_object('id',id,'object_key',object_key) FROM behappy.photos
                 WHERE room=r.id AND mime='application/vnd.behappy.encrypted' ORDER BY createdAt DESC LIMIT 1))
      FROM behappy.rooms r WHERE r.room_key_hash='${fingerprint}' LIMIT 1`;
    const row = execFileSync(
      "docker",
      [
        "exec",
        "-i",
        process.argv[2],
        "psql",
        "-XqAt",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
      ],
      { input: sql, encoding: "utf8" },
    );
    await verifyRestoredContent(JSON.parse(row), process.argv[3], key);
    console.log("복원한 편지 한 통과 사진 한 장을 열었어요.");
  } catch {
    console.error(
      "복원본을 열지 못했어요. 편지·사진이 있는 공간의 열쇠와 버킷 사본을 확인해 주세요.",
    );
    process.exitCode = 1;
  }
}
