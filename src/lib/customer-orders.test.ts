import { describe, expect, it, vi } from "vitest";

import {
  CustomerOrderError,
  fetchCustomerOrderHistory,
  isCustomerOrderHistoryEnabled,
  type CustomerOrderConfig,
} from "@/lib/customer-orders";

const USER_ID = "f3900000-0000-4000-8000-000000000001";
const ORDER_ID = "f3910000-0000-4000-8000-000000000001";
const ITEM_ID = "f3920000-0000-4000-8000-000000000001";
const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "authenticated" }))}.signature`;

const CONFIG: CustomerOrderConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
  accessToken: ACCESS_TOKEN,
  userId: USER_ID,
};

const ORDER = {
  id: ORDER_ID,
  customer_id: USER_ID,
  restaurant_id: "f3930000-0000-4000-8000-000000000001",
  branch_id: "f3940000-0000-4000-8000-000000000001",
  payment_method_id: "f3980000-0000-4000-8000-000000000001",
  delivery_zone_id: "f3950000-0000-4000-8000-000000000001",
  fulfillment_type: "delivery",
  status: "pending",
  currency_code: "ILS",
  customer_name: "Customer A",
  customer_phone: "0599000000",
  delivery_address: "Nuseirat - Main Street",
  customer_note: "",
  subtotal: "24.50",
  delivery_fee: "5.00",
  total: "29.50",
  created_at: "2026-12-20T10:00:00Z",
  updated_at: "2026-12-20T10:00:00Z",
};

const ITEM = {
  id: ITEM_ID,
  order_id: ORDER_ID,
  item_name_ar: "وجبة تجريبية",
  item_name_en: "Sample meal",
  unit_price: "12.25",
  quantity: 2,
  selected_options: [
    {
      id: "f3960000-0000-4000-8000-000000000001",
      name_ar: "جبنة إضافية",
      name_en: "Extra cheese",
      price_delta: 1.25,
    },
  ],
  removed_ingredients: [
    {
      id: "f3970000-0000-4000-8000-000000000001",
      name_ar: "طماطم",
      name_en: "Tomato",
      allergen_code: null,
    },
  ],
  line_total: "24.50",
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("customer order history reader", () => {
  it("keeps order history disabled unless explicitly enabled", () => {
    expect(isCustomerOrderHistoryEnabled({})).toBe(false);
    expect(isCustomerOrderHistoryEnabled({ VITE_DAWQLY_ORDER_HISTORY_MODE: "demo" })).toBe(false);
    expect(isCustomerOrderHistoryEnabled({ VITE_DAWQLY_ORDER_HISTORY_MODE: "LIVE" })).toBe(true);
  });

  it("rejects untrusted hosts and privileged or mismatched credentials before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const serviceToken = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "service_role" }))}.signature`;
    const mismatchedToken = `header.${btoa(JSON.stringify({ sub: ORDER_ID, role: "authenticated" }))}.signature`;

    for (const unsafeConfig of [
      { ...CONFIG, url: "https://attacker.example" },
      { ...CONFIG, url: "https://user:password@example.supabase.co" },
      { ...CONFIG, publishableKey: "sb_secret_test_key" },
      { ...CONFIG, accessToken: serviceToken },
      { ...CONFIG, accessToken: mismatchedToken },
    ]) {
      await expect(fetchCustomerOrderHistory(unsafeConfig, {}, fetcher)).rejects.toMatchObject({
        code: "configuration",
      });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("accepts the restaurant delivery handoff status in customer order history", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([{ ...ORDER, status: "out_for_delivery" }]))
      .mockResolvedValueOnce(jsonResponse([ITEM]))
      .mockResolvedValueOnce(jsonResponse([{ code: "ILS", minor_units: 2 }]));

    const history = await fetchCustomerOrderHistory(CONFIG, {}, fetcher);
    expect(history[0]?.status).toBe("out_for_delivery");
  });

  it("loads only the current customer's orders, items, and currency metadata", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([ORDER]))
      .mockResolvedValueOnce(jsonResponse([ITEM]))
      .mockResolvedValueOnce(jsonResponse([{ code: "ILS", minor_units: 2 }]));

    const history = await fetchCustomerOrderHistory(CONFIG, {}, fetcher);

    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      id: ORDER_ID,
      customer_id: USER_ID,
      status: "pending",
      payment_method_id: "f3980000-0000-4000-8000-000000000001",
      subtotal: "24.50",
      delivery_fee: "5.00",
      total: "29.50",
      currency_minor_units: 2,
    });
    expect(history[0]?.items).toHaveLength(1);
    expect(history[0]?.items[0]).toMatchObject({
      id: ITEM_ID,
      item_name_en: "Sample meal",
      quantity: 2,
      line_total: "24.50",
      selected_options: [
        {
          name_ar: "جبنة إضافية",
          name_en: "Extra cheese",
        },
      ],
    });
    expect(fetcher).toHaveBeenCalledTimes(3);

    const [ordersUrl, ordersInit] = fetcher.mock.calls[0] ?? [];
    expect(String(ordersUrl)).toContain("/rest/v1/orders?");
    expect(String(ordersUrl)).toContain(`customer_id=eq.${USER_ID}`);
    expect(String(ordersUrl)).toContain("created_at.desc");
    expect(new URL(String(ordersUrl)).searchParams.get("select")).toContain("payment_method_id");
    expect(String(ordersUrl)).toContain("limit=20");
    expect(ordersInit?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${CONFIG.accessToken}`,
    });
    expect(ordersInit?.cache).toBe("no-store");

    const [itemsUrl] = fetcher.mock.calls[1] ?? [];
    expect(String(itemsUrl)).toContain("/rest/v1/order_items?");
    expect(String(itemsUrl)).toContain(ORDER_ID);
    expect(new URL(String(itemsUrl)).searchParams.get("select")).toContain("removed_ingredients");
    expect(history[0]?.items[0]?.removed_ingredients).toEqual([
      {
        id: "f3970000-0000-4000-8000-000000000001",
        name_ar: "طماطم",
        name_en: "Tomato",
        allergen_code: null,
      },
    ]);

    const [currencyUrl] = fetcher.mock.calls[2] ?? [];
    expect(String(currencyUrl)).toContain("/rest/v1/currencies?");
    expect(String(currencyUrl)).toContain("ILS");
  });

  it("supports dine-in orders without a delivery zone", async () => {
    const legacyOrder = {
      ...ORDER,
      payment_method_id: null,
      delivery_zone_id: null,
      fulfillment_type: "dine_in",
      delivery_address: "",
      delivery_fee: "0.0000",
      total: ORDER.subtotal,
    };
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([legacyOrder]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([{ code: "ILS", minor_units: 2 }]));

    const history = await fetchCustomerOrderHistory(CONFIG, {}, fetcher);

    expect(history).toHaveLength(1);
    expect(history[0]?.delivery_zone_id).toBeNull();
    expect(history[0]?.fulfillment_type).toBe("dine_in");
  });

  it("returns an empty history without querying items or currencies", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([]));
    await expect(fetchCustomerOrderHistory(CONFIG, {}, fetcher)).resolves.toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("bounds the requested page size to fifty orders", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([]));
    await fetchCustomerOrderHistory(CONFIG, { limit: 500 }, fetcher);
    const [url] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toContain("limit=50");
  });

  it("rejects any order record whose customer id does not match the active account", async () => {
    const otherCustomerOrder = {
      ...ORDER,
      customer_id: "f3990000-0000-4000-8000-000000000009",
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([otherCustomerOrder]));
    await expect(fetchCustomerOrderHistory(CONFIG, {}, fetcher)).rejects.toBeInstanceOf(
      CustomerOrderError,
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed order items and missing currency metadata", async () => {
    const malformedItem = { ...ITEM, order_id: "f3980000-0000-4000-8000-000000000008" };
    const itemFetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([ORDER]))
      .mockResolvedValueOnce(jsonResponse([malformedItem]))
      .mockResolvedValueOnce(jsonResponse([{ code: "ILS", minor_units: 2 }]));
    await expect(fetchCustomerOrderHistory(CONFIG, {}, itemFetcher)).rejects.toMatchObject({
      code: "server",
    });

    const currencyFetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([ORDER]))
      .mockResolvedValueOnce(jsonResponse([ITEM]))
      .mockResolvedValueOnce(jsonResponse([]));
    await expect(fetchCustomerOrderHistory(CONFIG, {}, currencyFetcher)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("maps unauthenticated and network errors to safe messages", async () => {
    const forbidden = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ message: "private server detail" }, 403));
    await expect(fetchCustomerOrderHistory(CONFIG, {}, forbidden)).rejects.toMatchObject({
      code: "auth",
      status: 403,
    });

    const offline = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    await expect(fetchCustomerOrderHistory(CONFIG, {}, offline)).rejects.toMatchObject({
      code: "network",
    });
  });
});
