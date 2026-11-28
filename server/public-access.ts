// The socket peer comes from the transport. Client-supplied forwarding headers cannot mint a budget.
export function publicAccessBudget(now = Date.now, perPeer = 15, total = 60) {
  const buckets = new Map<string, { until: number; used: number }>();
  return (path: string, peer: string) => {
    const at = now();
    for (const [key, bucket] of buckets)
      if (bucket.until <= at) buckets.delete(key);

    const limits = [
      [path + "|" + peer, perPeer],
      [path, total],
    ] as const;
    for (const [key, cap] of limits) {
      const bucket = buckets.get(key);
      if (bucket && bucket.used >= cap)
        return Math.ceil((bucket.until - at) / 1000);
    }
    for (const [key] of limits) {
      const bucket = buckets.get(key) ?? { until: at + 60_000, used: 0 };
      bucket.used++;
      buckets.set(key, bucket);
    }
    return 0;
  };
}
