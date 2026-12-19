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
};

export type CheckoutPayload = {
  p_restaurant_id: string;
  p_branch_id: string;
  p_delivery_zone_id: string;
  p_customer_name: string;
  p_customer_phone: string;
  p_delivery_address: string;
  p_customer_note?: string;
  p_items: CheckoutItemInput[];
  p_request_key: string;
};

export type CheckoutConfig = {
  supabaseUrl: string;
  anonKey: string;
  accessToken: string;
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

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
  return globalThis.atob(padded);
}

function isPrivilegedKey(key: string): boolean {
  const trimmed = key.trim();
  // Never allow a privileged key in a browser bundle, including non-JWT secret keys.
  if (trimmed.startsWith("sb_secret_")) return true;
  const parts = trimmed.split(".");
  if (parts.length !== 3) return false;
  const payload = parts[1];
  if (!payload) return false;
  try {
    const parsed: unknown = JSON.parse(decodeBase64Url(payload));
    if (parsed === null || typeof parsed !== "object") return false;
    return (parsed as Record<string, unknown>)["role"] === "service_role";
  } catch {
    return false;
  }
}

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
    Boolean(env.VITE_SUPABASE_URL?.trim()) &&
    Boolean(publicKey) &&
    !isPrivilegedKey(publicKey ?? "")
  );
}

export function validateCheckoutPayload(payload: CheckoutPayload): void {
  for (const [label, value] of [
    ["restaurant", payload.p_restaurant_id],
    ["branch", payload.p_branch_id],
    ["delivery zone", payload.p_delivery_zone_id],
    ["request key", payload.p_request_key],
  ] as const) {
    if (!UUID.test(value)) {
      throw new CheckoutError(`Invalid ${label} UUID`, "invalid");
    }
  }
  if (!payload.p_customer_name.trim() || payload.p_customer_name.length > 160) {
    throw new CheckoutError("Customer name is required (maximum 160 characters)", "invalid");
  }
  if (!/^[+0-9()\s-]{5,40}$/.test(payload.p_customer_phone)) {
    throw new CheckoutError("Enter a valid customer phone number", "invalid");
  }
  if (payload.p_delivery_address.trim().length < 3 || payload.p_delivery_address.length > 500) {
    throw new CheckoutError("Delivery address is required (3–500 characters)", "invalid");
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
  if (!config.supabaseUrl.trim() || !config.anonKey.trim()) {
    throw new CheckoutError("Supabase URL and publishable key are required", "disabled");
  }
  if (isPrivilegedKey(config.anonKey)) {
    throw new CheckoutError(
      "Privileged Supabase keys cannot be used in the browser; use a publishable key.",
      "disabled",
    );
  }
  if (!config.accessToken.trim()) {
    throw new CheckoutError("Sign in before submitting an order", "auth");
  }
  if (isPrivilegedKey(config.accessToken)) {
    throw new CheckoutError(
      "Privileged Supabase access tokens cannot be used in the browser; use a signed-in user session.",
      "disabled",
    );
  }
  validateCheckoutPayload(payload);

  const baseUrl = config.supabaseUrl.replace(/\/+$/, "");
  let response: Response;
  try {
    response = await fetcher(`${baseUrl}/rest/v1/rpc/submit_order`, {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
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
