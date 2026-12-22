import { describe, expect, it, vi } from "vitest";

import {
  PlatformAdminError,
  fetchPlatformAdminOperationalOverview,
  fetchPlatformAdminRestaurants,
  fetchPlatformAdminUsers,
  fetchPlatformRoleAudit,
  isCurrentUserPlatformAdmin,
  setPlatformAdminRole,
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
      .mockResolvedValueOnce(jsonResponse([{ ...RESTAURANT, published_branch_count: -1 }]));
    await expect(fetchPlatformAdminRestaurants(CONFIG, {}, fetcher)).rejects.toMatchObject({
      code: "server",
    });

    const inconsistent = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ ...RESTAURANT, can_publish: false }]));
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

const USER_ROW = {
  user_id: USER_ID,
  email: "admin@example.invalid",
  display_name: "Platform Admin",
  preferred_locale: "ar",
  is_anonymous: false,
  is_platform_admin: true,
  created_at: "2026-12-20T10:00:00Z",
};

const AUDIT_ROW = {
  id: 7,
  actor_user_id: USER_ID,
  target_user_id: RESTAURANT_ID,
  action: "GRANT_ADMIN",
  occurred_at: "2026-12-22T10:00:00Z",
};

describe("platform admin user and role management", () => {
  it("lists users through the admin-only RPC with bounded search and pagination", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([USER_ROW]));
    await expect(
      fetchPlatformAdminUsers(CONFIG, { search: " admin ", limit: 25, offset: 50 }, fetcher),
    ).resolves.toEqual([USER_ROW]);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).pathname).toBe("/rest/v1/rpc/admin_list_users");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      p_search: "admin",
      p_limit: 25,
      p_offset: 50,
    });
  });

  it("rejects invalid user query values and malformed or inconsistent rows", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      fetchPlatformAdminUsers(CONFIG, { search: "x".repeat(81) }, fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(fetchPlatformAdminUsers(CONFIG, { limit: 0 }, fetcher)).rejects.toMatchObject({
      code: "invalid",
    });
    await expect(fetchPlatformAdminUsers(CONFIG, { offset: -1 }, fetcher)).rejects.toMatchObject({
      code: "invalid",
    });
    expect(fetcher).not.toHaveBeenCalled();

    const badUuid = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ ...USER_ROW, user_id: "not-a-uuid" }]));
    await expect(fetchPlatformAdminUsers(CONFIG, {}, badUuid)).rejects.toMatchObject({
      code: "server",
    });

    const anonAdmin = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ ...USER_ROW, is_anonymous: true, is_platform_admin: true }]),
      );
    await expect(fetchPlatformAdminUsers(CONFIG, {}, anonAdmin)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("grants and revokes the platform role through the matching audited RPC", async () => {
    const grantFetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(true));
    await expect(setPlatformAdminRole(CONFIG, USER_ID, true, grantFetcher)).resolves.toBe(true);
    const [grantUrl, grantInit] = grantFetcher.mock.calls[0] ?? [];
    expect(new URL(String(grantUrl)).pathname).toBe("/rest/v1/rpc/admin_grant_platform_admin");
    expect(JSON.parse(String(grantInit?.body))).toEqual({ p_user_id: USER_ID });

    const revokeFetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(false));
    await expect(setPlatformAdminRole(CONFIG, USER_ID, false, revokeFetcher)).resolves.toBe(false);
    const [revokeUrl] = revokeFetcher.mock.calls[0] ?? [];
    expect(new URL(String(revokeUrl)).pathname).toBe("/rest/v1/rpc/admin_revoke_platform_admin");
  });

  it("rejects invalid role targets and non-boolean confirmation", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(setPlatformAdminRole(CONFIG, "not-a-uuid", true, fetcher)).rejects.toMatchObject({
      code: "invalid",
    });
    expect(fetcher).not.toHaveBeenCalled();

    const badPayload = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({ ok: true }));
    await expect(setPlatformAdminRole(CONFIG, USER_ID, true, badPayload)).rejects.toMatchObject({
      code: "server",
    });

    const conflict = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({}, 409));
    await expect(setPlatformAdminRole(CONFIG, USER_ID, true, conflict)).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("reads the recent role audit trail with validated rows", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([AUDIT_ROW]));
    await expect(fetchPlatformRoleAudit(CONFIG, 10, fetcher)).resolves.toEqual([AUDIT_ROW]);
    const [url] = fetcher.mock.calls[0] ?? [];
    const parsed = new URL(String(url));
    expect(parsed.pathname).toBe("/rest/v1/platform_role_audit");
    expect(parsed.searchParams.get("order")).toBe("occurred_at.desc,id.desc");
    expect(parsed.searchParams.get("limit")).toBe("10");

    await expect(fetchPlatformRoleAudit(CONFIG, 0, vi.fn<typeof fetch>())).rejects.toMatchObject({
      code: "invalid",
    });
    const malformed = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ ...AUDIT_ROW, action: "DELETE_USER" }]));
    await expect(fetchPlatformRoleAudit(CONFIG, 10, malformed)).rejects.toMatchObject({
      code: "server",
    });
  });
});

const OVERVIEW_ROW = {
  generated_at: "2026-12-22T10:00:00Z",
  registered_users: 12,
  guest_accounts: 3,
  platform_admins: 2,
  restaurants_total: 5,
  restaurants_published: 2,
  restaurants_unpublished: 3,
  restaurants_ready_to_publish: 1,
  orders_total: 40,
  orders_pending: 4,
  orders_in_progress: 6,
  orders_completed: 25,
  orders_cancelled: 5,
  orders_last_24h: 9,
  orders_delivery: 31,
  orders_dine_in: 9,
};

describe("platform admin operational overview", () => {
  it("reads aggregate operational counters through the admin-only RPC", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([OVERVIEW_ROW]));
    await expect(fetchPlatformAdminOperationalOverview(CONFIG, fetcher)).resolves.toEqual(
      OVERVIEW_ROW,
    );
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).pathname).toBe("/rest/v1/rpc/admin_operational_overview");
    expect(init?.method).toBe("POST");
  });

  it("rejects malformed, negative or incomplete overview counters", async () => {
    for (const payload of [
      null,
      [],
      { ...OVERVIEW_ROW, generated_at: "not-a-date" },
      { ...OVERVIEW_ROW, orders_total: -1 },
      { ...OVERVIEW_ROW, orders_total: 1.5 },
      { ...OVERVIEW_ROW, orders_total: "40" },
      { ...OVERVIEW_ROW, guest_accounts: undefined },
    ]) {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(payload));
      await expect(fetchPlatformAdminOperationalOverview(CONFIG, fetcher)).rejects.toMatchObject({
        code: "server",
      });
    }
  });

  it("surfaces backend denial without retrying as a public request", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({}, 403));
    await expect(fetchPlatformAdminOperationalOverview(CONFIG, fetcher)).rejects.toMatchObject({
      code: "auth",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
