import { describe, expect, it, vi } from "vitest";

import {
  AuthError,
  clearStoredAuthSession,
  getAuthConfig,
  isSessionExpiring,
  readStoredAuthSession,
  refreshAuthSession,
  signInWithPassword,
  signInAnonymously,
  isGuestCheckoutEnabled,
  signOutFromAuth,
  signUpWithEmail,
  validateCredentials,
  writeStoredAuthSession,
  type AuthSession,
} from "@/lib/auth-client";

const CONFIG = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
};
const USER = {
  id: "10000000-0000-4000-8000-000000000001",
  email: "customer@example.com",
  user_metadata: { display_name: "Test Customer" },
};
const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: USER.id, role: "authenticated" }))}.signature`;
const SESSION = {
  access_token: ACCESS_TOKEN,
  refresh_token: "refresh-token-value-that-is-long-enough",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: USER,
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

describe("customer Auth client", () => {
  it("requires explicit live mode, a trusted Supabase URL, and a public key", () => {
    expect(
      getAuthConfig({
        VITE_DAWQLY_AUTH_MODE: "demo",
        VITE_SUPABASE_URL: CONFIG.url,
        VITE_SUPABASE_PUBLISHABLE_KEY: CONFIG.publishableKey,
      }),
    ).toBeNull();

    expect(
      getAuthConfig({
        VITE_DAWQLY_AUTH_MODE: "live",
        VITE_SUPABASE_URL: CONFIG.url,
        VITE_SUPABASE_PUBLISHABLE_KEY: CONFIG.publishableKey,
      }),
    ).toEqual(CONFIG);

    for (const unsafeUrl of [
      "https://example.com",
      "http://example.supabase.co",
      "javascript:alert(1)",
      "not a URL",
    ]) {
      expect(
        getAuthConfig({
          VITE_DAWQLY_AUTH_MODE: "live",
          VITE_SUPABASE_URL: unsafeUrl,
          VITE_SUPABASE_PUBLISHABLE_KEY: CONFIG.publishableKey,
        }),
      ).toBeNull();
    }
  });

  it("rejects credentialed, path-prefixed, query-bearing and non-standard hosted URLs", () => {
    for (const unsafeUrl of [
      "https://user:password@example.supabase.co",
      "https://example.supabase.co/rest/v1",
      "https://example.supabase.co?redirect=https://attacker.example",
      "https://example.supabase.co#fragment",
      "https://example.supabase.co:8443",
    ]) {
      expect(
        getAuthConfig({
          VITE_DAWQLY_AUTH_MODE: "live",
          VITE_SUPABASE_URL: unsafeUrl,
          VITE_SUPABASE_PUBLISHABLE_KEY: CONFIG.publishableKey,
        }),
      ).toBeNull();
    }
  });

  it("accepts loopback HTTP only during local development", () => {
    const env = {
      VITE_DAWQLY_AUTH_MODE: "live",
      VITE_SUPABASE_URL: "http://127.0.0.1:54321",
      VITE_SUPABASE_PUBLISHABLE_KEY: CONFIG.publishableKey,
    };
    expect(getAuthConfig(env, { isDev: true })?.url).toBe("http://127.0.0.1:54321");
    expect(getAuthConfig(env, { isDev: false })).toBeNull();
  });

  it("rejects privileged and non-public keys", () => {
    for (const key of [
      "sb_secret_do_not_use",
      "not-a-publishable-key",
      "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature",
    ]) {
      expect(
        getAuthConfig({
          VITE_DAWQLY_AUTH_MODE: "live",
          VITE_SUPABASE_URL: CONFIG.url,
          VITE_SUPABASE_PUBLISHABLE_KEY: key,
        }),
      ).toBeNull();
    }
  });

  it("normalizes email and validates password bounds before making requests", () => {
    expect(validateCredentials(" Customer@Example.COM ", "12345678").email).toBe(
      "customer@example.com",
    );
    expect(() => validateCredentials("not-an-email", "12345678")).toThrow(AuthError);
    expect(() => validateCredentials("customer@example.com", "short")).toThrow(AuthError);
    expect(() => validateCredentials("customer@example.com", "p".repeat(129))).toThrow(AuthError);
  });

  it("rejects unsafe Auth endpoint configuration before sending credentials", async () => {
    const fetcher = vi.fn<typeof fetch>();

    for (const config of [
      { ...CONFIG, url: "https://attacker.example" },
      { ...CONFIG, url: "https://user:password@example.supabase.co" },
      { ...CONFIG, url: "https://example.supabase.co/rest/v1" },
      { ...CONFIG, publishableKey: "sb_secret_test_key" },
      { ...CONFIG, publishableKey: "not-a-public-key" },
    ]) {
      await expect(
        signInWithPassword(config, USER.email, "12345678", fetcher),
      ).rejects.toMatchObject({ code: "configuration" });
    }

    expect(fetcher).not.toHaveBeenCalled();
  });

  it("applies the same configuration guard to signup, refresh and logout", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const unsafeConfig = { ...CONFIG, url: "https://attacker.example" };

    await expect(
      signUpWithEmail(
        unsafeConfig,
        { email: USER.email, password: "12345678", displayName: "Customer" },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "configuration" });
    await expect(
      refreshAuthSession(unsafeConfig, SESSION.refresh_token, fetcher),
    ).rejects.toMatchObject({ code: "configuration" });
    await expect(signOutFromAuth(unsafeConfig, ACCESS_TOKEN, fetcher)).rejects.toMatchObject({
      code: "configuration",
    });

    expect(fetcher).not.toHaveBeenCalled();
  });

  it("signs in through the password token endpoint with only the publishable key", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(SESSION));
    const session = await signInWithPassword(CONFIG, " CUSTOMER@example.com ", "12345678", fetcher);

    expect(session.user.id).toBe(USER.id);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://example.supabase.co/auth/v1/token?grant_type=password");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      email: "customer@example.com",
      password: "12345678",
    });
    expect(JSON.stringify(init?.headers)).not.toContain("service_role");
  });

  it("returns an email-confirmation state when signup does not return a session", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ ...USER, id: USER.id }));
    const result = await signUpWithEmail(
      CONFIG,
      {
        email: "Customer@example.com",
        password: "12345678",
        displayName: "Customer",
        emailRedirectTo: "https://app.example.com",
      },
      fetcher,
    );

    expect(result.user.id).toBe(USER.id);
    expect(result.session).toBeNull();
    expect(result.requiresEmailConfirmation).toBe(true);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain("/auth/v1/signup?redirect_to=");
    expect(decodeURIComponent(String(url))).toContain("https://app.example.com");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      email: "customer@example.com",
      data: { display_name: "Customer" },
    });
  });

  it("returns an immediate session when the Auth server confirms signup", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(SESSION));
    const result = await signUpWithEmail(
      CONFIG,
      { email: USER.email, password: "12345678", displayName: "Test Customer" },
      fetcher,
    );
    expect(result.requiresEmailConfirmation).toBe(false);
    expect(result.session?.access_token).toBe(SESSION.access_token);
  });

  it("refreshes an expired session using only its refresh token", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(SESSION));
    const refreshed = await refreshAuthSession(CONFIG, SESSION.refresh_token, fetcher);
    expect(refreshed.access_token).toBe(SESSION.access_token);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://example.supabase.co/auth/v1/token?grant_type=refresh_token");
    expect(JSON.parse(String(init?.body))).toEqual({
      refresh_token: SESSION.refresh_token,
    });
  });

  it("rejects session tokens whose role or subject does not match the returned user", async () => {
    const wrongSubject = `header.${btoa(JSON.stringify({ sub: "10000000-0000-4000-8000-000000000099", role: "authenticated" }))}.signature`;
    const serviceRole = `header.${btoa(JSON.stringify({ sub: USER.id, role: "service_role" }))}.signature`;

    for (const access_token of [wrongSubject, serviceRole]) {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValue(jsonResponse({ ...SESSION, access_token }));
      await expect(
        signInWithPassword(CONFIG, USER.email, "12345678", fetcher),
      ).rejects.toMatchObject({ code: "server" });
    }
  });

  it("rejects malformed session responses and maps Auth API failures", async () => {
    const malformed = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ access_token: "short" }));
    await expect(
      signInWithPassword(CONFIG, USER.email, "12345678", malformed),
    ).rejects.toMatchObject({ name: "AuthError", code: "server" });

    const rejected = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ msg: "Invalid login credentials" }, 400));
    await expect(
      signInWithPassword(CONFIG, USER.email, "12345678", rejected),
    ).rejects.toMatchObject({ code: "invalid", status: 400 });
  });

  it("handles network failures without echoing credentials", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error("network down"));
    await expect(
      signInWithPassword(CONFIG, USER.email, "do-not-log-this", fetcher),
    ).rejects.toMatchObject({ code: "network" });
  });

  it("rejects blank display names during registration", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      signUpWithEmail(
        CONFIG,
        { email: USER.email, password: "12345678", displayName: "   " },
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("calls the Auth logout endpoint with the current access token", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    await expect(signOutFromAuth(CONFIG, SESSION.access_token, fetcher)).resolves.toBeUndefined();
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://example.supabase.co/auth/v1/logout");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${SESSION.access_token}`,
    });
  });

  it("stores sessions in tab-scoped storage and clears them safely", () => {
    const storage = createStorage();
    const session = SESSION as AuthSession;
    writeStoredAuthSession(storage, session);
    expect(readStoredAuthSession(storage)).toEqual(session);
    expect(isSessionExpiring(session)).toBe(false);
    clearStoredAuthSession(storage);
    expect(readStoredAuthSession(storage)).toBeNull();
  });


  it("preserves the anonymous-user marker when restoring a stored session", () => {
    const storage = createStorage();
    const anonymousSession = {
      ...(SESSION as AuthSession),
      user: { ...USER, is_anonymous: true },
    };
    writeStoredAuthSession(storage, anonymousSession);
    expect(readStoredAuthSession(storage)?.user.is_anonymous).toBe(true);
  });

  it("drops corrupt or incomplete persisted sessions", () => {
    const storage = createStorage();
    storage.setItem("dawqly-auth-session", "{bad json");
    expect(readStoredAuthSession(storage)).toBeNull();
    expect(storage.getItem("dawqly-auth-session")).toBeNull();

    storage.setItem("dawqly-auth-session", JSON.stringify({ access_token: "broken" }));
    expect(readStoredAuthSession(storage)).toBeNull();
    expect(storage.getItem("dawqly-auth-session")).toBeNull();
  });

  it("requires an explicit guest-checkout flag and a public Turnstile site key", () => {
    expect(isGuestCheckoutEnabled({})).toBe(false);
    expect(isGuestCheckoutEnabled({ VITE_DAWQLY_GUEST_CHECKOUT: "true" })).toBe(false);
    expect(
      isGuestCheckoutEnabled({
        VITE_DAWQLY_GUEST_CHECKOUT: "false",
        VITE_DAWQLY_TURNSTILE_SITE_KEY: "0x4AAAAAAATestSiteKey1234",
      }),
    ).toBe(false);
    expect(
      isGuestCheckoutEnabled({
        VITE_DAWQLY_GUEST_CHECKOUT: "true",
        VITE_DAWQLY_TURNSTILE_SITE_KEY: "too short",
      }),
    ).toBe(false);
    expect(
      isGuestCheckoutEnabled({
        VITE_DAWQLY_GUEST_CHECKOUT: "true",
        VITE_DAWQLY_TURNSTILE_SITE_KEY: "0x4AAAAAAATestSiteKey1234",
      }),
    ).toBe(true);
  });

  it("creates an anonymous Auth session only with a CAPTCHA token", async () => {
    const anonymousUser = { ...USER, is_anonymous: true };
    const anonymousSession = {
      ...SESSION,
      user: anonymousUser,
      access_token: `header.${btoa(JSON.stringify({ sub: USER.id, role: "authenticated", is_anonymous: true }))}.signature`,
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(anonymousSession));

    const result = await signInAnonymously(CONFIG, "turnstile-one-time-token", fetcher);
    expect(result.user.is_anonymous).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://example.supabase.co/auth/v1/signup");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      "Content-Type": "application/json",
    });
    const body = JSON.parse(String(init?.body));
    expect(body).toEqual({
      data: {},
      gotrue_meta_security: { captcha_token: "turnstile-one-time-token" },
    });
    expect(JSON.stringify(init?.headers)).not.toContain("service_role");
  });

  it("refuses missing or oversized CAPTCHA tokens before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(signInAnonymously(CONFIG, "", fetcher)).rejects.toMatchObject({ code: "invalid" });
    await expect(signInAnonymously(CONFIG, "x".repeat(4097), fetcher)).rejects.toMatchObject({
      code: "invalid",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not accept a non-anonymous Auth response as a guest session", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(SESSION));
    await expect(signInAnonymously(CONFIG, "valid-captcha-token", fetcher)).rejects.toMatchObject({
      code: "server",
    });
  });
});
