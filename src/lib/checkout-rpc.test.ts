import { describe, expect, it, vi } from "vitest";

import {
  CheckoutError,
  isLiveCheckoutEnabled,
  submitCheckout,
  validateCheckoutPayload,
  type CheckoutItemInput,
  type CheckoutPayload,
} from "@/lib/checkout-rpc";

const payload: CheckoutPayload = {
  p_restaurant_id: "a1000000-0000-4000-8000-000000000001",
  p_branch_id: "a2000000-0000-4000-8000-000000000001",
  p_delivery_zone_id: "a3000000-0000-4000-8000-000000000001",
  p_customer_name: "Test Customer",
  p_customer_phone: "0500000000",
  p_delivery_address: "Test address, Gaza",
  p_customer_note: "CI test only",
  p_items: [
    {
      menu_item_id: "a4000000-0000-4000-8000-000000000001",
      quantity: 2,
      selected_option_ids: [],
    },
  ],
  p_request_key: "a5000000-0000-4000-8000-000000000001",
};

const validItem: CheckoutItemInput = payload.p_items[0]!;

function encodeBase64Url(value: unknown): string {
  return globalThis
    .btoa(JSON.stringify(value))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function makeJwt(payload: Record<string, unknown>): string {
  return `${encodeBase64Url({ alg: "HS256", typ: "JWT" })}.${encodeBase64Url(payload)}.signature`;
}

const USER_ID = "a9000000-0000-4000-8000-000000000001";
const USER_ACCESS_TOKEN = makeJwt({ sub: USER_ID, role: "authenticated" });
const PUBLIC_KEY = "sb_publishable_local-test-key";
const config = {
  supabaseUrl: "http://127.0.0.1:55431/",
  anonKey: PUBLIC_KEY,
  accessToken: USER_ACCESS_TOKEN,
  userId: USER_ID,
  liveEnabled: true,
};

describe("checkout RPC adapter — contract only; no live UI activation", () => {
  it("keeps the live gate closed unless explicitly enabled and configured", () => {
    expect(isLiveCheckoutEnabled({})).toBe(false);
    expect(
      isLiveCheckoutEnabled({
        VITE_DAWQLY_LIVE_CHECKOUT: "true",
        VITE_SUPABASE_URL: "https://example.supabase.co",
      }),
    ).toBe(false);
    expect(
      isLiveCheckoutEnabled({
        VITE_DAWQLY_LIVE_CHECKOUT: "true",
        VITE_SUPABASE_URL: "https://example.supabase.co",
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_public-test-key",
      }),
    ).toBe(true);
    expect(
      isLiveCheckoutEnabled({
        VITE_DAWQLY_LIVE_CHECKOUT: "true",
        VITE_SUPABASE_URL: "https://example.supabase.co",
        VITE_SUPABASE_ANON_KEY: makeJwt({ role: "anon" }),
      }),
    ).toBe(true);
    expect(
      isLiveCheckoutEnabled({
        VITE_DAWQLY_LIVE_CHECKOUT: "true",
        VITE_SUPABASE_URL: "https://example.supabase.co",
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_test_key",
      }),
    ).toBe(false);
    expect(
      isLiveCheckoutEnabled({
        VITE_DAWQLY_LIVE_CHECKOUT: "true",
        VITE_SUPABASE_URL: "https://example.supabase.co",
        VITE_SUPABASE_PUBLISHABLE_KEY: makeJwt({ role: "service_role" }),
      }),
    ).toBe(false);
  });

  it("refuses to send a privileged key from the browser", async () => {
    const fetcher = vi.fn();
    for (const key of ["sb_secret_test_key", makeJwt({ role: "service_role" })]) {
      await expect(
        submitCheckout({ ...config, anonKey: key }, payload, fetcher),
      ).rejects.toMatchObject({ code: "disabled" });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("refuses privileged or mismatched JWTs in the Authorization access token", async () => {
    const fetcher = vi.fn();
    const mismatchedToken = makeJwt({
      sub: "a9990000-0000-4000-8000-000000000099",
      role: "authenticated",
    });
    for (const accessToken of [
      "sb_secret_test_key",
      makeJwt({ sub: USER_ID, role: "service_role" }),
      mismatchedToken,
    ]) {
      await expect(
        submitCheckout({ ...config, accessToken }, payload, fetcher),
      ).rejects.toMatchObject({ code: "auth" });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects an unsafe endpoint or invalid publishable key before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    for (const invalidConfig of [
      { ...config, supabaseUrl: "https://attacker.example" },
      { ...config, supabaseUrl: "https://user:password@example.supabase.co" },
      { ...config, supabaseUrl: "https://example.supabase.co:8443" },
      { ...config, anonKey: "sb_secret_test_key" },
    ]) {
      await expect(submitCheckout(invalidConfig, payload, fetcher)).rejects.toMatchObject({
        code: "disabled",
      });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("refuses to submit when live checkout is disabled", async () => {
    const fetcher = vi.fn();
    await expect(
      submitCheckout({ ...config, liveEnabled: false }, payload, fetcher),
    ).rejects.toMatchObject({ code: "disabled" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("validates UUIDs, customer fields, quantities and modifier IDs before network", () => {
    expect(() => validateCheckoutPayload(payload)).not.toThrow();
    expect(() => validateCheckoutPayload({ ...payload, p_restaurant_id: "slug-not-uuid" })).toThrow(
      CheckoutError,
    );
    expect(() => validateCheckoutPayload({ ...payload, p_customer_name: " " })).toThrow(
      CheckoutError,
    );
    expect(() =>
      validateCheckoutPayload({
        ...payload,
        p_items: [{ ...validItem, quantity: 0 }],
      }),
    ).toThrow(CheckoutError);
    expect(() =>
      validateCheckoutPayload({
        ...payload,
        p_items: [{ ...validItem, selected_option_ids: ["not-a-uuid"] }],
      }),
    ).toThrow(CheckoutError);
    expect(() =>
      validateCheckoutPayload({
        ...payload,
        p_items: [
          {
            ...validItem,
            selected_option_ids: [
              "a6000000-0000-4000-8000-000000000001",
              "a6000000-0000-4000-8000-000000000001",
            ],
          },
        ],
      }),
    ).toThrow(CheckoutError);

    expect(() =>
      validateCheckoutPayload({
        ...payload,
        p_items: [{ ...validItem, removed_ingredient_ids: ["not-a-uuid"] }],
      }),
    ).toThrow(CheckoutError);
    expect(() =>
      validateCheckoutPayload({
        ...payload,
        p_items: [
          {
            ...validItem,
            removed_ingredient_ids: [
              "a8000000-0000-4000-8000-000000000001",
              "a8000000-0000-4000-8000-000000000001",
            ],
          },
        ],
      }),
    ).toThrow(CheckoutError);
    expect(() =>
      validateCheckoutPayload({
        ...payload,
        p_items: [
          {
            ...validItem,
            removed_ingredient_ids: Array(41).fill("a8000000-0000-4000-8000-000000000001"),
          },
        ],
      }),
    ).toThrow(CheckoutError);
  });

  it("sends only IDs and quantities with the authenticated JWT; confirms only on valid server order UUID", async () => {
    const orderId = "a7000000-0000-4000-8000-000000000001";
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(orderId), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await submitCheckout(config, payload, fetcher);
    expect(result).toEqual({ orderId, confirmed: true });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe("http://127.0.0.1:55431/rest/v1/rpc/submit_order");
    expect(init).toMatchObject({
      method: "POST",
      headers: expect.objectContaining({
        apikey: PUBLIC_KEY,
        Authorization: `Bearer ${USER_ACCESS_TOKEN}`,
      }),
    });
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject(payload);
    expect(body.p_payment_method_id).toBeUndefined();
  });

  it("does not report confirmation if the RPC response is not a valid UUID", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify("not-an-order-id"), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await expect(submitCheckout(config, payload, fetcher)).rejects.toMatchObject({
      code: "rpc",
    });
  });

  it("maps expired/unauthorized sessions to an auth error", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("denied", { status: 401 }));
    await expect(submitCheckout(config, payload, fetcher)).rejects.toMatchObject({
      code: "auth",
    });
  });

  it("maps network failures to retry guidance without changing request key", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    await expect(submitCheckout(config, payload, fetcher)).rejects.toMatchObject({
      code: "network",
    });
    expect(payload.p_request_key).toBe("a5000000-0000-4000-8000-000000000001");
  });
  it("binds Delivery checkout to a selected verified restaurant transfer destination", async () => {
    const paymentMethodId = "a6000000-0000-4000-8000-000000000099";
    const orderId = "a7000000-0000-4000-8000-000000000099";
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(orderId), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(
      submitCheckout(config, { ...payload, p_payment_method_id: paymentMethodId }, fetcher),
    ).resolves.toEqual({ orderId, confirmed: true });

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe("http://127.0.0.1:55431/rest/v1/rpc/submit_order_with_payment_method");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      p_payment_method_id: paymentMethodId,
      p_restaurant_id: payload.p_restaurant_id,
      p_request_key: payload.p_request_key,
    });
  });

  it("binds Dine-in checkout to the matching transfer destination RPC", async () => {
    const paymentMethodId = "a6000000-0000-4000-8000-000000000098";
    const dineInPayload: CheckoutPayload = {
      ...payload,
      p_fulfillment_type: "dine_in",
      p_delivery_zone_id: null,
      p_delivery_address: "",
      p_payment_method_id: paymentMethodId,
    };
    const orderId = "a7000000-0000-4000-8000-000000000098";
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(orderId), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await submitCheckout(config, dineInPayload, fetcher);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "http://127.0.0.1:55431/rest/v1/rpc/submit_dine_in_order_with_payment_method",
    );
    const body = JSON.parse(String(init?.body));
    expect(body.p_payment_method_id).toBe(paymentMethodId);
    expect(body).not.toHaveProperty("p_delivery_zone_id");
    expect(body).not.toHaveProperty("p_delivery_address");
  });

  it("submits dine-in orders through the dedicated RPC without delivery fields", async () => {
    const dineInPayload: CheckoutPayload = {
      ...payload,
      p_fulfillment_type: "dine_in",
      p_delivery_zone_id: null,
      p_delivery_address: "",
    };
    const orderId = "a7000000-0000-4000-8000-000000000002";
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(orderId), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(submitCheckout(config, dineInPayload, fetcher)).resolves.toEqual({
      orderId,
      confirmed: true,
    });
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe("http://127.0.0.1:55431/rest/v1/rpc/submit_dine_in_order");
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({
      p_restaurant_id: payload.p_restaurant_id,
      p_branch_id: payload.p_branch_id,
      p_customer_name: payload.p_customer_name,
      p_customer_phone: payload.p_customer_phone,
      p_items: payload.p_items,
      p_request_key: payload.p_request_key,
    });
    expect(body).not.toHaveProperty("p_delivery_zone_id");
    expect(body).not.toHaveProperty("p_delivery_address");
  });

  it("rejects inconsistent fulfillment and delivery fields", () => {
    expect(() =>
      validateCheckoutPayload({
        ...payload,
        p_fulfillment_type: "dine_in",
        p_delivery_zone_id: null,
        p_delivery_address: "a delivery address",
      }),
    ).toThrow(CheckoutError);
    expect(() =>
      validateCheckoutPayload({
        ...payload,
        p_fulfillment_type: "delivery",
        p_delivery_zone_id: null,
      }),
    ).toThrow(CheckoutError);
  });
});
