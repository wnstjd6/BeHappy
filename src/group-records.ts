// Preserve server order within each day, date or month.
export function groupRecords<T>(
  records: readonly T[],
  keyOf: (record: T) => string,
) {
  const groups = new Map<string, T[]>();
  for (const record of records) {
    const key = keyOf(record);
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }
  return groups;
}
