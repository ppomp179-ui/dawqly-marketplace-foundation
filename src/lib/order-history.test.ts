import { describe, expect, it, vi } from "vitest";

import { fetchCustomerOrderHistory, OrderHistoryError } from "@/lib/order-history";

const config = {
  url: "https://project.supabase.co",
  publishableKey: "sb_publishable_test",
};
const userId = "a2f8b6a0-35a4-4b6b-9f17-3d3b2f9c1e44";
const order = {
  id: "b3f9c7a1-46b5-4c7c-a028-4e4c3a0d2f55",
  restaurant_id: "c4a0d8b2-57c6-4d8d-b139-5f5d4b1e3a66",
  status: "pending",
  currency_code: "ILS",
  subtotal: "31.5000",
  delivery_fee: "5.0000",
  total: "36.5000",
  created_at: "2026-12-20T10:00:00.000Z",
};

describe("customer order history", () => {
  it("fetches only the signed-in customer's recent orders with exact decimal strings", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify([order]), { status: 200 }));
    const result = await fetchCustomerOrderHistory(config, userId, "user-access-token", fetcher);
    const [url, init] = fetcher.mock.calls[0]!;
    const parsedUrl = new URL(String(url));

    expect(parsedUrl.pathname).toBe("/rest/v1/orders");
    expect(parsedUrl.searchParams.get("customer_id")).toBe(`eq.${userId}`);
    expect(parsedUrl.searchParams.get("limit")).toBe("50");
    expect(parsedUrl.searchParams.get("order")).toBe("created_at.desc,id.desc");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer user-access-token");
    expect(result[0]?.total).toBe("36.5000");
  });

  it("rejects missing identity or token before making a request", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      fetchCustomerOrderHistory(config, "bad-id", "token", fetcher),
    ).rejects.toMatchObject({ code: "auth" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("maps session permission failures to an auth error", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("denied", { status: 403 }));
    await expect(
      fetchCustomerOrderHistory(config, userId, "token", fetcher),
    ).rejects.toBeInstanceOf(OrderHistoryError);
  });

  it("rejects malformed server records rather than rendering untrusted values", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify([{ ...order, total: 12.5 }]), { status: 200 }));
    await expect(
      fetchCustomerOrderHistory(config, userId, "token", fetcher),
    ).rejects.toMatchObject({ code: "invalid" });
  });

  it("returns an empty array for a valid empty history", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("[]", { status: 200 }));
    await expect(
      fetchCustomerOrderHistory(config, userId, "token", fetcher),
    ).resolves.toEqual([]);
  });

  it("surfaces backend-not-ready response without fake order data", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("missing", { status: 404 }));
    await expect(
      fetchCustomerOrderHistory(config, userId, "token", fetcher),
    ).rejects.toMatchObject({
      message: "Order history is not available on this backend yet.",
      code: "server",
    });
  });
});
