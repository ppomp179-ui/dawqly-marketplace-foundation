/**
 * Keeps the current checkout idempotency key across a same-tab page reload.
 *
 * Only a SHA-256 digest of the checkout payload and a random request UUID are
 * persisted in sessionStorage; customer names, phone numbers and addresses are
 * never written by this module. The authoritative payload fingerprint remains
 * enforced by the database RPC.
 */
export type CheckoutIdempotencyStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

type PendingCheckoutRequest = {
  fingerprint: string;
  requestKey: string;
};

export const CHECKOUT_IDEMPOTENCY_STORAGE_PREFIX = "dawqly-checkout-request-v1";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function storageKey(userId: string): string {
  return `${CHECKOUT_IDEMPOTENCY_STORAGE_PREFIX}:${userId}`;
}

async function hashFingerprint(userId: string, fingerprint: string): Promise<string | null> {
  try {
    const input = new TextEncoder().encode(`${userId}\n${fingerprint}`);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", input);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
  } catch {
    // Some restricted browser contexts do not expose Web Crypto. In that case
    // checkout still works, but only the in-memory retry key remains available.
    return null;
  }
}

function createRequestKey(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Return the same request key for an unchanged customer + payload in the
 * current tab session, including after a page reload. A changed payload gets
 * a fresh key so an intentional order edit is not mistaken for a retry.
 */
export async function getOrCreateCheckoutRequestKey(
  userId: string,
  fingerprint: string,
  storage: CheckoutIdempotencyStorage | null,
): Promise<string> {
  if (!UUID.test(userId) || typeof fingerprint !== "string" || fingerprint.length === 0) {
    throw new Error("A valid user and checkout fingerprint are required.");
  }

  const hashedFingerprint = await hashFingerprint(userId, fingerprint);
  const key = storageKey(userId);

  if (storage && hashedFingerprint) {
    try {
      const raw = storage.getItem(key);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (
          isRecord(parsed) &&
          parsed["fingerprint"] === hashedFingerprint &&
          typeof parsed["requestKey"] === "string" &&
          UUID.test(parsed["requestKey"])
        ) {
          return parsed["requestKey"];
        }
      }
    } catch {
      // Ignore malformed or unavailable session data and issue a fresh key.
    }
  }

  const requestKey = createRequestKey();
  if (storage && hashedFingerprint) {
    try {
      const pending: PendingCheckoutRequest = {
        fingerprint: hashedFingerprint,
        requestKey,
      };
      storage.setItem(key, JSON.stringify(pending));
    } catch {
      // The caller retains the returned key in memory for same-page retries.
    }
  }
  return requestKey;
}

/** Remove the pending key after the server has confirmed the order. */
export function clearPendingCheckoutRequestKey(
  userId: string,
  storage: CheckoutIdempotencyStorage | null,
): void {
  if (!UUID.test(userId) || !storage) return;
  try {
    storage.removeItem(storageKey(userId));
  } catch {
    // A confirmed order is never rolled back because browser storage failed.
  }
}
