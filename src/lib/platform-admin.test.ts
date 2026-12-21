import { describe, expect, it, vi } from "vitest";

import {
  PlatformAdminError,
  fetchPlatformAdminRestaurants,
  isCurrentUserPlatformAdmin,
  setPlatformRestaurantPublication,
  type PlatformAdminConfig,
} from "@/lib/platform-admin";

const USER_ID = "a1100000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "a1200000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "authenticated" }))}.signature`;

const CONFIG: PlatformAdminConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
  accessToken: ACCESS_TOKEN,
  userId: USER_ID,
};

const RESTAURANT = {
  id: RESTAURANT_ID,
  slug: "demo-restaurant",
  name_ar: "مطعم تجريبي",
  name_en: "Demo Restaurant",
  currency_code: "ILS",
  is_published: false,
  created_at: "2026-12-20T10:00:00Z",
  updated_at: "2026-12-20T10:00:00Z",
  published_branch_count: 1,
  published_category_count: 1,
  publishable_menu_item_count: 1,
  can_publish: true,
};

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("platform admin client", () => {
  it("rejects privileged, untrusted and mismatched configurations before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const serviceToken = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "service_role" }))}.signature`;
    const mismatch = `header.${btoa(JSON.stringify({ sub: RESTAURANT_ID, role: "authenticated" }))}.signature`;

    for (const config of [
      { ...CONFIG, url: "https://attacker.example" },
      { ...CONFIG, publishableKey: "sb_secret_private" },
      { ...CONFIG, accessToken: serviceToken },
      { ...CONFIG, accessToken: mismatch },
    ]) {
      await expect(isCurrentUserPlatformAdmin(config, fetcher)).rejects.toMatchObject({
        code: "configuration",
      });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("checks only the current user's admin row through the RLS-protected table", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ user_id: USER_ID, role: "admin" }]));

    await expect(isCurrentUserPlatformAdmin(CONFIG, fetcher)).resolves.toBe(true);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    const parsed = new URL(String(url));
    expect(parsed.pathname).toBe("/rest/v1/user_roles");
    expect(parsed.searchParams.get("user_id")).toBe(`eq.${USER_ID}`);
    expect(parsed.searchParams.get("role")).toBe("eq.admin");
    expect(parsed.searchParams.get("limit")).toBe("1");
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${ACCESS_TOKEN}`);
  });

  it("returns false when the current user has no admin role", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([]));
    await expect(isCurrentUserPlatformAdmin(CONFIG, fetcher)).resolves.toBe(false);
  });

  it("rejects a role response that attempts to identify a different user", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ user_id: RESTAURANT_ID, role: "admin" }]));
    await expect(isCurrentUserPlatformAdmin(CONFIG, fetcher)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("lists restaurants through the admin-only RPC with bounded filters", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([RESTAURANT]));
    await expect(
      fetchPlatformAdminRestaurants(
        CONFIG,
        { status: "unpublished", search: "demo", limit: 25, offset: 50 },
        fetcher,
      ),
    ).resolves.toEqual([RESTAURANT]);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).pathname).toBe("/rest/v1/rpc/admin_list_restaurants");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      p_status: "unpublished",
      p_search: "demo",
      p_limit: 25,
      p_offset: 50,
    });
  });

  it("rejects invalid list filters before sending a request", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      fetchPlatformAdminRestaurants(CONFIG, { status: "pending" as "all" }, fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      fetchPlatformAdminRestaurants(CONFIG, { search: "x".repeat(81) }, fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      fetchPlatformAdminRestaurants(CONFIG, { limit: 101 }, fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects malformed restaurant rows rather than displaying unvalidated data", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ ...RESTAURANT, is_published: "true" }]));
    await expect(fetchPlatformAdminRestaurants(CONFIG, {}, fetcher)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("rejects inconsistent or malformed publication readiness metrics", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ ...RESTAURANT, published_branch_count: -1 }]),
      );
    await expect(fetchPlatformAdminRestaurants(CONFIG, {}, fetcher)).rejects.toMatchObject({
      code: "server",
    });

    const inconsistent = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse([{ ...RESTAURANT, can_publish: false }]),
    );
    await expect(fetchPlatformAdminRestaurants(CONFIG, {}, inconsistent)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("publishes or unpublishes through the admin-only RPC", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(true));
    await expect(
      setPlatformRestaurantPublication(CONFIG, RESTAURANT_ID, true, fetcher),
    ).resolves.toBeUndefined();
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).pathname).toBe("/rest/v1/rpc/admin_set_restaurant_publication");
    expect(JSON.parse(String(init?.body))).toEqual({
      p_restaurant_id: RESTAURANT_ID,
      p_is_published: true,
    });
  });

  it("surfaces backend permission denial without retrying as a public request", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ message: "denied" }, 403))
      .mockResolvedValueOnce(jsonResponse({ message: "denied" }, 403));
    await expect(fetchPlatformAdminRestaurants(CONFIG, {}, fetcher)).rejects.toBeInstanceOf(
      PlatformAdminError,
    );
    await expect(
      setPlatformRestaurantPublication(CONFIG, RESTAURANT_ID, false, fetcher),
    ).rejects.toMatchObject({ code: "auth" });
  });
});
