import { describe, expect, it, vi } from "vitest";

import {
  readPasswordRecoverySessionFromHash,
  requestPasswordResetEmail,
  updatePasswordWithRecovery,
} from "@/lib/auth-client";

const CONFIG = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
};
const USER_ID = "10000000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = `header.${btoa(
  JSON.stringify({ sub: USER_ID, role: "authenticated", email: "customer@example.com" }),
)}.signature`;
const REFRESH_TOKEN = "refresh-token-value-that-is-long-enough";

function encodeBase64Url(value: string): string {
  return btoa(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("password recovery client", () => {
  it("requests a reset email with a normalized address and a trusted redirect", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));

    await requestPasswordResetEmail(
      CONFIG,
      " Customer@Example.com ",
      { redirectTo: "https://dawqly.example/account" },
      fetcher,
    );

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "https://example.supabase.co/auth/v1/recover?redirect_to=https%3A%2F%2Fdawqly.example%2Faccount",
    );
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init?.body))).toEqual({ email: "customer@example.com" });
  });

  it("rejects invalid emails and untrusted redirects before any request", async () => {
    const fetcher = vi.fn<typeof fetch>();

    await expect(
      requestPasswordResetEmail(CONFIG, "not-an-email", {}, fetcher),
    ).rejects.toMatchObject({ code: "invalid" });

    for (const redirectTo of [
      "javascript:alert(1)",
      "http://dawqly.example/account",
      "https://user:password@dawqly.example/account",
      "https://dawqly.example/account#token",
      "not a url",
    ]) {
      await expect(
        requestPasswordResetEmail(CONFIG, "customer@example.com", { redirectTo }, fetcher),
      ).rejects.toMatchObject({ code: "configuration" });
    }

    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects an untrusted Auth origin without sending the email", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      requestPasswordResetEmail(
        { ...CONFIG, url: "https://attacker.example" },
        "customer@example.com",
        {},
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "configuration" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("updates the password with the recovery bearer token and validates the new password", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        id: USER_ID,
        email: "customer@example.com",
        user_metadata: { display_name: "Customer" },
      }),
    );

    const user = await updatePasswordWithRecovery(CONFIG, ACCESS_TOKEN, "NewPassword123", fetcher);

    expect(user.id).toBe(USER_ID);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://example.supabase.co/auth/v1/user");
    expect(init?.method).toBe("PUT");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init?.body))).toEqual({ password: "NewPassword123" });

    const badFetcher = vi.fn<typeof fetch>();
    await expect(
      updatePasswordWithRecovery(CONFIG, ACCESS_TOKEN, "short", badFetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      updatePasswordWithRecovery(CONFIG, "not-a-recovery-token", "NewPassword123", badFetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(badFetcher).not.toHaveBeenCalled();
  });

  it("rejects a recovery token whose subject does not match an authenticated token", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const anonToken = `header.${encodeBase64Url(
      JSON.stringify({ sub: USER_ID, role: "anon" }),
    )}.signature`;

    await expect(
      updatePasswordWithRecovery(CONFIG, anonToken, "NewPassword123", fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("parses only recovery fragments with a valid authenticated access token", () => {
    const fragment = new URLSearchParams({
      access_token: ACCESS_TOKEN,
      refresh_token: REFRESH_TOKEN,
      expires_in: "3600",
      token_type: "bearer",
      type: "recovery",
    }).toString();

    const session = readPasswordRecoverySessionFromHash(`#${fragment}`, 1_700_000_000_000);
    expect(session).toMatchObject({
      access_token: ACCESS_TOKEN,
      refresh_token: REFRESH_TOKEN,
      expires_in: 3600,
      expires_at: 1_700_003_600,
      user: { id: USER_ID, email: "customer@example.com" },
    });

    expect(readPasswordRecoverySessionFromHash("", 1_700_000_000_000)).toBeNull();
    expect(
      readPasswordRecoverySessionFromHash(
        `#${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(fragment)), type: "signup" }).toString()}`,
      ),
    ).toBeNull();
    expect(
      readPasswordRecoverySessionFromHash(
        `#${new URLSearchParams({
          access_token: "short",
          refresh_token: REFRESH_TOKEN,
          expires_in: "3600",
          type: "recovery",
        }).toString()}`,
      ),
    ).toBeNull();
  });
});
