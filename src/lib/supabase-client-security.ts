export type TrustedSupabaseOriginOptions = {
  allowLoopback?: boolean;
};

export function decodeJwtClaims(token: string): Record<string, unknown> | null {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    const parsed: unknown = JSON.parse(globalThis.atob(padded));
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Accept only Supabase publishable keys or legacy anon JWTs.
 * A public key is not a user credential; all authenticated requests still
 * require a per-user access token and server-side RLS checks.
 */
export function isSupabasePublishableKey(value: string): boolean {
  const key = value.trim();
  if (key.startsWith("sb_publishable_")) return key.length > "sb_publishable_".length;
  if (key.startsWith("sb_secret_")) return false;
  return decodeJwtClaims(key)?.["role"] === "anon";
}

/** Validate the untrusted JWT claims before a client adapter sends the token. */
export function isAuthenticatedSupabaseUserToken(token: string, userId: string): boolean {
  const claims = decodeJwtClaims(token);
  return Boolean(claims && claims["role"] === "authenticated" && claims["sub"] === userId);
}

/**
 * Resolve a Supabase project origin. Hosted projects must use HTTPS and the
 * standard port. Loopback HTTP is opt-in for local development/tests only.
 */
export function getTrustedSupabaseOrigin(
  value: string,
  options: TrustedSupabaseOriginOptions = {},
): URL | null {
  if (!value.trim()) return null;

  try {
    const url = new URL(value);
    const remoteSupabase =
      url.protocol === "https:" &&
      url.hostname.endsWith(".supabase.co") &&
      (url.port === "" || url.port === "443");
    const loopback =
      options.allowLoopback === true &&
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

    if (
      (!remoteSupabase && !loopback) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/"
    ) {
      return null;
    }

    return new URL(url.origin);
  } catch {
    return null;
  }
}
