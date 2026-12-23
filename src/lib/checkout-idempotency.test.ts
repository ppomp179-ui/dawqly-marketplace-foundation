import { describe, expect, it } from "vitest";

import {
  CHECKOUT_IDEMPOTENCY_STORAGE_PREFIX,
  clearPendingCheckoutRequestKey,
  getOrCreateCheckoutRequestKey,
} from "@/lib/checkout-idempotency";

const userId = "a6000000-0000-4000-8000-000000000001";

function createMemoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
    values,
  };
}

describe("checkout idempotency persistence", () => {
  it("reuses the pending request key for an identical payload after remount", async () => {
    const sessionStorage = createMemoryStorage();
    const fingerprint = JSON.stringify({
      restaurant_id: "a1000000-0000-4000-8000-000000000001",
      customer_name: "Test Customer",
      customer_phone: "+970 59 900 0000",
      delivery_address: "Nuseirat, Main Street",
    });

    const firstKey = await getOrCreateCheckoutRequestKey(userId, fingerprint, sessionStorage);
    const keyAfterReload = await getOrCreateCheckoutRequestKey(
      userId,
      fingerprint,
      sessionStorage,
    );

    expect(firstKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(keyAfterReload).toBe(firstKey);
  });

  it("creates a new key when the checkout payload changes", async () => {
    const sessionStorage = createMemoryStorage();

    const firstKey = await getOrCreateCheckoutRequestKey(userId, '{"quantity":1}', sessionStorage);
    const changedKey = await getOrCreateCheckoutRequestKey(
      userId,
      '{"quantity":2}',
      sessionStorage,
    );

    expect(changedKey).not.toBe(firstKey);
  });

  it("keeps pending keys isolated by authenticated user", async () => {
    const sessionStorage = createMemoryStorage();
    const otherUserId = "a7000000-0000-4000-8000-000000000001";

    const firstUserKey = await getOrCreateCheckoutRequestKey(
      userId,
      '{"order":"same"}',
      sessionStorage,
    );
    const secondUserKey = await getOrCreateCheckoutRequestKey(
      otherUserId,
      '{"order":"same"}',
      sessionStorage,
    );

    expect(secondUserKey).not.toBe(firstUserKey);
    expect(sessionStorage.values.has(`${CHECKOUT_IDEMPOTENCY_STORAGE_PREFIX}:${userId}`)).toBe(
      true,
    );
    expect(
      sessionStorage.values.has(`${CHECKOUT_IDEMPOTENCY_STORAGE_PREFIX}:${otherUserId}`),
    ).toBe(true);
  });

  it("persists only a digest and a random key, never customer details", async () => {
    const sessionStorage = createMemoryStorage();
    const fingerprint = JSON.stringify({
      customer_name: "Private Customer Name",
      customer_phone: "+970 59 900 0000",
      delivery_address: "Private home address",
    });

    await getOrCreateCheckoutRequestKey(userId, fingerprint, sessionStorage);
    const stored = [...sessionStorage.values.values()].join("\n");

    expect(stored).not.toContain("Private Customer Name");
    expect(stored).not.toContain("+970 59 900 0000");
    expect(stored).not.toContain("Private home address");
    expect(stored).toMatch(/"fingerprint":"[0-9a-f]{64}"/);
  });

  it("replaces malformed storage data and clears the pending key after confirmation", async () => {
    const sessionStorage = createMemoryStorage();
    const key = `${CHECKOUT_IDEMPOTENCY_STORAGE_PREFIX}:${userId}`;
    sessionStorage.setItem(key, "{not-json");

    const requestKey = await getOrCreateCheckoutRequestKey(
      userId,
      '{"quantity":1}',
      sessionStorage,
    );
    expect(requestKey).toMatch(/^[0-9a-f-]{36}$/i);
    expect(() => JSON.parse(sessionStorage.getItem(key) ?? "")).not.toThrow();

    clearPendingCheckoutRequestKey(userId, sessionStorage);
    expect(sessionStorage.getItem(key)).toBeNull();
  });

  it("does not persist when session storage is unavailable", async () => {
    const firstKey = await getOrCreateCheckoutRequestKey(userId, '{"quantity":1}', null);
    const secondKey = await getOrCreateCheckoutRequestKey(userId, '{"quantity":1}', null);

    expect(firstKey).not.toBe(secondKey);
  });
});
