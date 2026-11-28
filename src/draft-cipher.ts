import * as SecureStore from "expo-secure-store";
import { decryptDraft, encryptDraft, newPrivateKey } from "./private-content";

function draftKey(create: boolean) {
  const name = "behappy.drafts.device.v1";
  const existing = SecureStore.getItem(name);
  if (existing) return existing;
  if (!create) throw Error("초안 열쇠를 찾지 못했어요.");
  const key = newPrivateKey();
  SecureStore.setItem(name, key, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return key;
}
export const sealDraft = (id: string, json: string) =>
  encryptDraft(draftKey(true), "BeHappy/draft/" + id, json);
export const openDraft = (id: string, box: string) =>
  decryptDraft(draftKey(false), "BeHappy/draft/" + id, box);
