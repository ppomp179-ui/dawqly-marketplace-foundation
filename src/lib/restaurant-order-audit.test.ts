import { describe, expect, it, vi } from "vitest";

import {
  fetchRestaurantOrderAuditEvents,
  type RestaurantOrderAuditConfig,
} from "@/lib/restaurant-order-audit";

const USER_ID = "a9100000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "a9100000-0000-4000-8000-000000000002";
const ORDER_ID = "a9100000-0000-4000-8000-000000000003";
const ACTOR_ID = "a9100000-0000-4000-8000-000000000004";
const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "authenticated" }))}.signature`;

const CONFIG: RestaurantOrderAuditConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
  accessToken: ACCESS_TOKEN,
  userId: USER_ID,
};

const EVENT = {
  id: "9007199254740999",
  restaurant_id: RESTAURANT_ID,
  actor_user_id: ACTOR_ID,
  entity_type: "order_status",
  entity_id: ORDER_ID,
  action: "UPDATE",
  details: {
    previous_status: "ready",
    new_status: "out_for_delivery",
    actor_role: "authenticated",
  },
  occurred_at: "2026-12-20T19:30:00.000Z",
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("restaurant order audit reader", () => {
  it("loads only the selected restaurant's status events and preserves bigint IDs as strings", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([EVENT]));
    const result = await fetchRestaurantOrderAuditEvents(
      CONFIG,
      RESTAURANT_ID,
      { limit: 40 },
      fetcher,
    );

    expect(result).toEqual([
      {
        id: "9007199254740999",
        restaurant_id: RESTAURANT_ID,
        actor_user_id: ACTOR_ID,
        entity_id: ORDER_ID,
        previous_status: "ready",
        new_status: "out_for_delivery",
        actor_role: "authenticated",
        occurred_at: EVENT.occurred_at,
      },
    ]);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    const endpoint = new URL(String(url));
    expect(endpoint.origin).toBe(CONFIG.url);
    expect(endpoint.pathname).toBe("/rest/v1/audit_events");
    expect(endpoint.searchParams.get("restaurant_id")).toBe(`eq.${RESTAURANT_ID}`);
    expect(endpoint.searchParams.get("entity_type")).toBe("eq.order_status");
    expect(endpoint.searchParams.get("limit")).toBe("40");
    expect(endpoint.searchParams.get("order")).toBe("occurred_at.desc,id.desc");
    expect(init?.cache).toBe("no-store");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${ACCESS_TOKEN}`,
    });
  });

  it("returns an empty array when there is no status history", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([]));
    await expect(
      fetchRestaurantOrderAuditEvents(CONFIG, RESTAURANT_ID, {}, fetcher),
    ).resolves.toEqual([]);
  });

  it("rejects unsafe credentials and endpoints before making a request", async () => {
    const serviceToken = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "service_role" }))}.signature`;
    const otherUserToken = `header.${btoa(JSON.stringify({ sub: ACTOR_ID, role: "authenticated" }))}.signature`;
    const fetcher = vi
      .fn<typeof fetch>();

    for (const config of [
      { ...CONFIG, url: "https://attacker.example" },
      { ...CONFIG, url: "https://user:password@example.supabase.co" },
      { ...CONFIG, publishableKey: "sb_secret_test_key" },
      { ...CONFIG, accessToken: serviceToken },
      { ...CONFIG, accessToken: otherUserToken },
    ]) {
      await expect(
        fetchRestaurantOrderAuditEvents(config, RESTAURANT_ID, {}, fetcher),
      ).rejects.toMatchObject({ code: "configuration" });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects invalid restaurant IDs without contacting Supabase", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      fetchRestaurantOrderAuditEvents(CONFIG, "not-a-uuid", {}, fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects cross-tenant, malformed and invalid status events", async () => {
    const fetcher = vi.fn<typeof fetch>();
    for (const row of [
      { ...EVENT, restaurant_id: ACTOR_ID },
      { ...EVENT, entity_id: "not-an-order-id" },
      { ...EVENT, details: { ...EVENT.details, previous_status: "unknown" } },
      { ...EVENT, actor_user_id: "not-a-user-id" },
      { ...EVENT, details: "not-json" },
    ]) {
      fetcher.mockResolvedValueOnce(jsonResponse([row]));
      await expect(
        fetchRestaurantOrderAuditEvents(CONFIG, RESTAURANT_ID, {}, fetcher),
      ).rejects.toMatchObject({ code: "server" });
    }
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it("maps permission failures to an authentication error", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ message: "denied" }, 403));
    await expect(
      fetchRestaurantOrderAuditEvents(CONFIG, RESTAURANT_ID, {}, fetcher),
    ).rejects.toMatchObject({ name: "RestaurantOrderAuditError", code: "auth", status: 403 });
  });

  it("rejects responses larger than the requested limit", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([EVENT, EVENT]));
    await expect(
      fetchRestaurantOrderAuditEvents(CONFIG, RESTAURANT_ID, { limit: 1 }, fetcher),
    ).rejects.toMatchObject({ code: "server" });
  });
});
