import { describe, expect, it } from "vitest";

import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

const USER_ID = "f3900000-0000-4000-8000-000000000001";

function jwt(payload: Record<string, unknown>): string {
  const encoded = globalThis.btoa(JSON.stringify(payload));
  return `header.${encoded}.signature`;
}

describe("Supabase browser credential validation", () => {
  it("accepts only publishable keys or legacy anon JWTs", () => {
    expect(isSupabasePublishableKey("sb_publishable_public-key")).toBe(true);
    expect(isSupabasePublishableKey(jwt({ role: "anon" }))).toBe(true);
    expect(isSupabasePublishableKey("sb_secret_private-key")).toBe(false);
    expect(isSupabasePublishableKey(jwt({ role: "service_role" }))).toBe(false);
    expect(isSupabasePublishableKey("not-a-key")).toBe(false);
  });

  it("binds access tokens to the authenticated role and expected user", () => {
    expect(
      isAuthenticatedSupabaseUserToken(jwt({ sub: USER_ID, role: "authenticated" }), USER_ID),
    ).toBe(true);
    expect(
      isAuthenticatedSupabaseUserToken(
        jwt({ sub: "f3900000-0000-4000-8000-000000000099", role: "authenticated" }),
        USER_ID,
      ),
    ).toBe(false);
    expect(
      isAuthenticatedSupabaseUserToken(jwt({ sub: USER_ID, role: "service_role" }), USER_ID),
    ).toBe(false);
    expect(isAuthenticatedSupabaseUserToken("not-a-jwt", USER_ID)).toBe(false);
  });

  it("accepts hosted Supabase HTTPS origins only on the standard port", () => {
    expect(getTrustedSupabaseOrigin("https://example.supabase.co")?.origin).toBe(
      "https://example.supabase.co",
    );
    expect(getTrustedSupabaseOrigin("https://example.supabase.co:443")?.origin).toBe(
      "https://example.supabase.co",
    );
    for (const value of [
      "https://attacker.example",
      "http://example.supabase.co",
      "https://example.supabase.co:8443",
      "https://user:password@example.supabase.co",
      "https://example.supabase.co/rest/v1",
      "https://example.supabase.co?next=https://attacker.example",
      "https://example.supabase.co#fragment",
      "not-a-url",
    ]) {
      expect(getTrustedSupabaseOrigin(value)).toBeNull();
    }
  });

  it("allows loopback HTTP only when explicitly enabled", () => {
    expect(getTrustedSupabaseOrigin("http://127.0.0.1:55431")).toBeNull();
    expect(
      getTrustedSupabaseOrigin("http://127.0.0.1:55431", { allowLoopback: true })?.origin,
    ).toBe("http://127.0.0.1:55431");
  });
});
