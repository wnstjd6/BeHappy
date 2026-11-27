// A lease keeps two overlapping deployments from picking the same pending delivery.
export function pushQueue(store, deliver) {
  let running,
    requested = false;
  async function flushBatch() {
    const now = Date.now(),
      lease = now + 120000;
    const { claimed: rows, more } = await store.transaction(
      async ({ all, get, run }) => {
        const items = await all(
          "SELECT id,payload,attempts FROM push_outbox WHERE retry_at<=? ORDER BY retry_at LIMIT 50",
          now,
        );
        const claimed = [];
        for (const item of items) {
          const { recipient, message } = JSON.parse(item.payload);
          const member =
            recipient &&
            message &&
            (await get(
              "SELECT id FROM members WHERE id=? AND push=?",
              recipient,
              message.to,
            ));
          if (!member) {
            await run("DELETE FROM push_outbox WHERE id=?", item.id);
            continue;
          }
          await run(
            "UPDATE push_outbox SET retry_at=?,attempts=attempts+1 WHERE id=?",
            lease,
            item.id,
          );
          claimed.push({ ...item, message });
        }
        return { claimed, more: items.length === 50 };
      },
    );
    if (!rows.length) return more;
    const messages = rows.map((r) => r.message);
    const tickets = await deliver(messages);
    await store.transaction(async ({ run }) => {
      for (const [i, row] of rows.entries()) {
        const ticket = tickets?.[i];
        if (
          ticket?.status === "ok" ||
          ticket?.details?.error === "DeviceNotRegistered"
        ) {
          await run(
            "DELETE FROM push_outbox WHERE id=? AND retry_at=?",
            row.id,
            lease,
          );
          if (ticket?.details?.error === "DeviceNotRegistered")
            await run(
              "UPDATE members SET push=NULL WHERE push=?",
              messages[i].to,
            );
        } else {
          const delay = Math.min(
            3600000,
            60000 * 2 ** Math.min(row.attempts, 6),
          );
          await run(
            "UPDATE push_outbox SET retry_at=? WHERE id=? AND retry_at=?",
            now + delay,
            row.id,
            lease,
          );
        }
      }
    });
    return more;
  }
  async function drain() {
    do {
      requested = false;
      if (await flushBatch()) requested = true;
    } while (requested);
  }
  return {
    flush() {
      requested = true;
      return (running ??= drain().finally(() => {
        running = undefined;
      }));
    },
  };
}
