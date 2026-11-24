// A name ending in a final consonant takes 이 before 의/차례: 준성 → 준성이, 미주 → 미주.
export function familiar(name: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 ? name + "이" : name;
}
