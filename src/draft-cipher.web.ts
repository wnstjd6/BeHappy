// Store a non-extractable CryptoKey in IndexedDB. Only ciphertext goes in localStorage.
async function deviceKey(create: boolean): Promise<CryptoKey> {
  const candidate = create
    ? await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
        "encrypt",
        "decrypt",
      ])
    : null;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("behappy-draft-keys", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("keys");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("keys", "readwrite");
      const keys = tx.objectStore("keys");
      const read = keys.get("device");
      let result: CryptoKey | null;
      read.onsuccess = () => {
        result = read.result || candidate;
        if (!read.result && candidate) keys.add(candidate, "device");
      };
      tx.oncomplete = () => {
        db.close();
        if (result) resolve(result);
        else reject(Error("초안 열쇠를 찾지 못했어요."));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

const text = new TextEncoder();
const decode = (value: string) =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
function encode(bytes: Uint8Array) {
  let chars = "";
  for (let i = 0; i < bytes.length; i += 8192)
    chars += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(chars);
}
export async function sealDraft(id: string, json: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deviceKey(true);
  const box = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: text.encode(id) },
    key,
    text.encode(json),
  );
  return encode(iv) + "." + encode(new Uint8Array(box));
}
export async function openDraft(id: string, box: string) {
  const [nonce, ciphertext] = box.split(".");
  const key = await deviceKey(false);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decode(nonce), additionalData: text.encode(id) },
    key,
    decode(ciphertext),
  );
  return new TextDecoder().decode(plain);
}
