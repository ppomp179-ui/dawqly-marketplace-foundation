import { describe, expect, it, vi } from "vitest";

import {
  canTransitionRestaurantOrder,
  fetchRestaurantOrders,
  isRestaurantOrdersEnabled,
  transitionRestaurantOrder,
  type RestaurantOrderConfig,
} from "@/lib/restaurant-orders";

const USER_ID = "a1000000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "a1000000-0000-4000-8000-000000000002";
const BRANCH_ID = "a1000000-0000-4000-8000-000000000003";
const ORDER_ID = "a1000000-0000-4000-8000-000000000004";
const ITEM_ID = "a1000000-0000-4000-8000-000000000005";
const OPTION_ID = "a1000000-0000-4000-8000-000000000006";
const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "authenticated" }))}.signature`;

const CONFIG: RestaurantOrderConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
  accessToken: ACCESS_TOKEN,
  userId: USER_ID,
};

const ORDER = {
  id: ORDER_ID,
  restaurant_id: RESTAURANT_ID,
  branch_id: BRANCH_ID,
  delivery_zone_id: "a1100000-0000-4000-8000-000000000099",
  fulfillment_type: "delivery",
  status: "pending",
  currency_code: "ILS",
  customer_name: "عميل تجريبي",
  customer_phone: "+970 599 000 000",
  delivery_address: "النصيرات",
  customer_note: "",
  subtotal: "25.00",
  delivery_fee: "5.00",
  total: "30.00",
  created_at: "2026-12-20T10:00:00.000Z",
  updated_at: "2026-12-20T10:00:00.000Z",
};

const ITEM = {
  id: ITEM_ID,
  order_id: ORDER_ID,
  restaurant_id: RESTAURANT_ID,
  menu_item_id: ITEM_ID,
  item_name_ar: "وجبة تجريبية",
  item_name_en: "Test meal",
  unit_price: "25.00",
  quantity: 1,
  selected_options: [{ id: OPTION_ID, name_ar: "جبنة", name_en: "Cheese", price_delta: 2.5 }],
  removed_ingredients: [
    {
      id: "a1000000-0000-4000-8000-000000000007",
      name_ar: "طماطم",
      name_en: "Tomato",
      allergen_code: null,
    },
  ],
  line_total: "25.00",
};

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("restaurant order queue adapter", () => {
  it("allows ready dine-in orders to complete without delivery handoff", () => {
    expect(canTransitionRestaurantOrder("ready", "completed", "dine_in")).toBe(true);
    expect(canTransitionRestaurantOrder("ready", "out_for_delivery", "dine_in")).toBe(false);
  });

  it("keeps ready delivery orders on the delivery handoff path", () => {
    expect(canTransitionRestaurantOrder("ready", "out_for_delivery", "delivery")).toBe(true);
    expect(canTransitionRestaurantOrder("ready", "completed", "delivery")).toBe(false);
  });

  it("keeps the live order queue disabled unless explicitly enabled", () => {
    expect(isRestaurantOrdersEnabled({})).toBe(false);
    expect(isRestaurantOrdersEnabled({ VITE_DAWQLY_RESTAURANT_ORDERS_MODE: "demo" })).toBe(false);
    expect(isRestaurantOrdersEnabled({ VITE_DAWQLY_RESTAURANT_ORDERS_MODE: " LIVE " })).toBe(true);
  });

  it("fetches only this restaurant's orders and their order item snapshots", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([ORDER]))
      .mockResolvedValueOnce(jsonResponse([ITEM]))
      .mockResolvedValueOnce(jsonResponse([{ code: "ILS", minor_units: 2 }]));

    const result = await fetchRestaurantOrders(CONFIG, RESTAURANT_ID, {}, fetcher);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: ORDER_ID,
      restaurant_id: RESTAURANT_ID,
      currency_minor_units: 2,
      status: "pending",
      items: [
        {
          id: ITEM_ID,
          selected_options: [{ id: OPTION_ID, name_en: "Cheese", price_delta: "2.5" }],
        },
      ],
    });
    expect(fetcher).toHaveBeenCalledTimes(3);

    const [ordersUrl, init] = fetcher.mock.calls[0] ?? [];
    expect(String(ordersUrl)).toContain("/rest/v1/orders?");
    expect(new URL(String(ordersUrl)).searchParams.get("restaurant_id")).toBe(
      `eq.${RESTAURANT_ID}`,
    );
    expect(init?.cache).toBe("no-store");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${ACCESS_TOKEN}`,
    });

    const [itemsUrl] = fetcher.mock.calls[1] ?? [];
    expect(new URL(String(itemsUrl)).searchParams.get("restaurant_id")).toBe(`eq.${RESTAURANT_ID}`);
    expect(new URL(String(itemsUrl)).searchParams.get("order_id")).toBe(`in.(${ORDER_ID})`);
    expect(new URL(String(itemsUrl)).searchParams.get("select")).toContain("removed_ingredients");
    expect(result[0]?.items[0]?.removed_ingredients).toEqual([
      {
        id: "a1000000-0000-4000-8000-000000000007",
        name_ar: "طماطم",
        name_en: "Tomato",
        allergen_code: null,
      },
    ]);
  });

  it("returns early for an empty order queue", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse([]));
    await expect(fetchRestaurantOrders(CONFIG, RESTAURANT_ID, {}, fetcher)).resolves.toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects order rows returned from another tenant", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([{ ...ORDER, restaurant_id: "a1990000-0000-4000-8000-000000000099" }]),
      );
    await expect(fetchRestaurantOrders(CONFIG, RESTAURANT_ID, {}, fetcher)).rejects.toMatchObject({
      code: "server",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects order items outside the restaurant or requested orders", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse([ORDER]))
      .mockResolvedValueOnce(
        jsonResponse([{ ...ITEM, restaurant_id: "a1990000-0000-4000-8000-000000000099" }]),
      )
      .mockResolvedValueOnce(jsonResponse([{ code: "ILS", minor_units: 2 }]));
    await expect(fetchRestaurantOrders(CONFIG, RESTAURANT_ID, {}, fetcher)).rejects.toMatchObject({
      code: "server",
    });
  });

  it("validates status transitions using the SQL state machine", () => {
    expect(canTransitionRestaurantOrder("pending", "accepted")).toBe(true);
    expect(canTransitionRestaurantOrder("accepted", "preparing")).toBe(true);
    expect(canTransitionRestaurantOrder("preparing", "ready")).toBe(true);
    expect(canTransitionRestaurantOrder("ready", "out_for_delivery")).toBe(true);
    expect(canTransitionRestaurantOrder("out_for_delivery", "completed")).toBe(true);
    expect(canTransitionRestaurantOrder("ready", "completed")).toBe(false);
    expect(canTransitionRestaurantOrder("pending", "preparing")).toBe(false);
    expect(canTransitionRestaurantOrder("completed", "cancelled")).toBe(false);
  });

  it("calls only the protected status RPC, never a direct table update", async () => {
    const dineInFetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(
      transitionRestaurantOrder(CONFIG, ORDER_ID, "ready", "completed", dineInFetcher, "dine_in"),
    ).resolves.toBeUndefined();
    expect(dineInFetcher).toHaveBeenCalledTimes(1);

    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(
      transitionRestaurantOrder(CONFIG, ORDER_ID, "pending", "accepted", fetcher),
    ).resolves.toBeUndefined();

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://example.supabase.co/rest/v1/rpc/transition_order_status");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      p_order_id: ORDER_ID,
      p_next_status: "accepted",
    });
    expect(init?.cache).toBe("no-store");
  });

  it("rejects invalid status transitions and privileged tokens before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      transitionRestaurantOrder(CONFIG, ORDER_ID, "pending", "ready", fetcher),
    ).rejects.toMatchObject({ code: "invalid" });

    const privilegedToken = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "service_role" }))}.signature`;
    await expect(
      fetchRestaurantOrders(
        { ...CONFIG, accessToken: privilegedToken },
        RESTAURANT_ID,
        {},
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "configuration" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
