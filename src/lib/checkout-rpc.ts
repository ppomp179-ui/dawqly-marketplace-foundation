import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

/**
 * Typed boundary for the secure Supabase submit_order RPC.
 *
 * This module is intentionally not wired into the demo cart or UI. It is safe to
 * import in production builds because the live gate is disabled unless explicitly
 * enabled at build time and configured with a Supabase URL + publishable key.
 * Never send client-calculated prices or display labels as trusted order inputs.
 */
export type CheckoutItemInput = {
  menu_item_id: string;
  quantity: number;
  selected_option_ids?: string[];
  removed_ingredient_ids?: string[];
};

export type CheckoutPayload = {
  p_restaurant_id: string;
  p_branch_id: string;
  p_delivery_zone_id: string | null;
  p_customer_name: string;
  p_customer_phone: string;
  p_delivery_address: string;
  p_fulfillment_type?: "delivery" | "dine_in";
  p_customer_note?: string;
  p_items: CheckoutItemInput[];
  p_request_key: string;
  p_payment_method_id?: string;
};

export type CheckoutConfig = {
  supabaseUrl: string;
  anonKey: string;
  accessToken: string;
  userId: string;
  liveEnabled: boolean;
};

export type CheckoutResult = {
  orderId: string;
  confirmed: true;
};

export class CheckoutError extends Error {
  constructor(
    message: string,
    public readonly code: "disabled" | "invalid" | "auth" | "network" | "rpc",
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isLiveCheckoutEnabled(env: {
  VITE_DAWQLY_LIVE_CHECKOUT?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Legacy name kept for compatibility with older local env files. */
  VITE_SUPABASE_ANON_KEY?: string;
}): boolean {
  const publicKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim();
  return (
    env.VITE_DAWQLY_LIVE_CHECKOUT === "true" &&
    getTrustedSupabaseOrigin(env.VITE_SUPABASE_URL ?? "") !== null &&
    isSupabasePublishableKey(publicKey ?? "")
  );
}

export function validateCheckoutPayload(payload: CheckoutPayload): void {
  const fulfillmentType = payload.p_fulfillment_type ?? "delivery";
  if (fulfillmentType !== "delivery" && fulfillmentType !== "dine_in") {
    throw new CheckoutError("Invalid order fulfillment type", "invalid");
  }
  if (payload.p_payment_method_id !== undefined && !UUID.test(payload.p_payment_method_id)) {
    throw new CheckoutError("Invalid restaurant payment method UUID", "invalid");
  }
  for (const [label, value] of [
    ["restaurant", payload.p_restaurant_id],
    ["branch", payload.p_branch_id],
    ["request key", payload.p_request_key],
  ] as const) {
    if (!UUID.test(value)) {
      throw new CheckoutError(`Invalid ${label} UUID`, "invalid");
    }
  }
  if (fulfillmentType === "delivery") {
    if (!payload.p_delivery_zone_id || !UUID.test(payload.p_delivery_zone_id)) {
      throw new CheckoutError("A valid delivery zone is required", "invalid");
    }
    if (payload.p_delivery_address.trim().length < 3 || payload.p_delivery_address.length > 500) {
      throw new CheckoutError("Delivery address is required (3–500 characters)", "invalid");
    }
  } else if (payload.p_delivery_zone_id !== null || payload.p_delivery_address !== "") {
    throw new CheckoutError("Dine-in orders must not include delivery details", "invalid");
  }
  if (!payload.p_customer_name.trim() || payload.p_customer_name.length > 160) {
    throw new CheckoutError("Customer name is required (maximum 160 characters)", "invalid");
  }
  if (!/^[+0-9()\s-]{5,40}$/.test(payload.p_customer_phone)) {
    throw new CheckoutError("Enter a valid customer phone number", "invalid");
  }
  if ((payload.p_customer_note ?? "").length > 1000) {
    throw new CheckoutError("Order note is too long", "invalid");
  }
  if (
    !Array.isArray(payload.p_items) ||
    payload.p_items.length < 1 ||
    payload.p_items.length > 50
  ) {
    throw new CheckoutError("Cart must contain 1–50 item lines", "invalid");
  }
  for (const item of payload.p_items) {
    if (
      !UUID.test(item.menu_item_id) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 50
    ) {
      throw new CheckoutError("Invalid menu item or quantity", "invalid");
    }
    const options = item.selected_option_ids ?? [];
    if (!Array.isArray(options) || options.length > 40 || options.some((id) => !UUID.test(id))) {
      throw new CheckoutError("Invalid modifier option IDs", "invalid");
    }
    if (new Set(options).size !== options.length) {
      throw new CheckoutError("Duplicate modifier selection", "invalid");
    }
    const removed = item.removed_ingredient_ids ?? [];
    if (
      !Array.isArray(removed) ||
      removed.length > 40 ||
      removed.some((id) => typeof id !== "string" || !UUID.test(id))
    ) {
      throw new CheckoutError("Invalid removed ingredient IDs", "invalid");
    }
    if (new Set(removed).size !== removed.length) {
      throw new CheckoutError("Duplicate removed ingredient", "invalid");
    }
  }
}

export async function submitCheckout(
  config: CheckoutConfig,
  payload: CheckoutPayload,
  fetcher: typeof fetch = fetch,
): Promise<CheckoutResult> {
  if (!config.liveEnabled) {
    throw new CheckoutError(
      "Live checkout is disabled. This site is still in demo mode.",
      "disabled",
    );
  }
  const origin = getTrustedSupabaseOrigin(config.supabaseUrl, { allowLoopback: true });
  if (!origin || !isSupabasePublishableKey(config.anonKey)) {
    throw new CheckoutError("A trusted Supabase URL and publishable key are required.", "disabled");
  }
  if (!isAuthenticatedSupabaseUserToken(config.accessToken, config.userId)) {
    throw new CheckoutError(
      "Sign in with a valid user session before submitting an order.",
      "auth",
    );
  }
  if (!UUID.test(config.userId)) {
    throw new CheckoutError("The signed-in customer identity is invalid.", "auth");
  }
  validateCheckoutPayload(payload);

  const isDineIn = payload.p_fulfillment_type === "dine_in";
  const hasTransferMethod = payload.p_payment_method_id !== undefined;
  const rpcName = isDineIn
    ? hasTransferMethod
      ? "submit_dine_in_order_with_payment_method"
      : "submit_dine_in_order"
    : hasTransferMethod
      ? "submit_order_with_payment_method"
      : "submit_order";
  const endpoint = new URL(`/rest/v1/rpc/${rpcName}`, origin).toString();
  const paymentMethod = hasTransferMethod
    ? { p_payment_method_id: payload.p_payment_method_id }
    : {};
  const common = {
    p_restaurant_id: payload.p_restaurant_id,
    p_branch_id: payload.p_branch_id,
    p_customer_name: payload.p_customer_name,
    p_customer_phone: payload.p_customer_phone,
    ...(payload.p_customer_note === undefined ? {} : { p_customer_note: payload.p_customer_note }),
    p_items: payload.p_items,
    p_request_key: payload.p_request_key,
    ...paymentMethod,
  };
  const rpcPayload = isDineIn
    ? common
    : {
        ...common,
        p_delivery_zone_id: payload.p_delivery_zone_id,
        p_delivery_address: payload.p_delivery_address,
      };
  let response: Response;
  try {
    response = await fetcher(endpoint, {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(rpcPayload),
    });
  } catch {
    throw new CheckoutError(
      "Network error submitting order. Retry with the same request key.",
      "network",
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new CheckoutError(
      "Session expired or checkout permission denied. Sign in again.",
      "auth",
    );
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new CheckoutError(
      detail
        ? `Order was rejected by the server: ${detail.slice(0, 240)}`
        : "Order was rejected by the server",
      "rpc",
    );
  }

  const raw: unknown = await response.json().catch(() => null);
  const orderId = typeof raw === "string" ? raw : null;
  if (!orderId || !UUID.test(orderId)) {
    throw new CheckoutError(
      "Server response did not contain a valid order ID; do not show confirmation.",
      "rpc",
    );
  }
  return { orderId, confirmed: true };
}
