import type { AuthConfig } from "@/lib/auth-client";
import { getCurrencyMinorUnits, type CurrencyCode } from "@/lib/i18n";

export type CustomerOrder = {
  id: string;
  status: "pending" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
  currency_code: CurrencyCode;
  subtotal: string;
  delivery_fee: string;
  total: string;
  created_at: string;
  restaurant_id: string;
};

export class OrderHistoryError extends Error {
  constructor(
    message: string,
    public readonly code: "configuration" | "auth" | "network" | "server" | "invalid",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "OrderHistoryError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set<CustomerOrder["status"]>([
  "pending",
  "accepted",
  "preparing",
  "ready",
  "completed",
  "cancelled",
]);

function isDecimal(value: unknown): value is string {
  return typeof value === "string" && /^(?:0|[1-9]\d*)(?:\.\d{1,4})?$/.test(value);
}

function isSupportedCurrency(value: string): value is CurrencyCode {
  try {
    getCurrencyMinorUnits(value as CurrencyCode);
    return true;
  } catch {
    return false;
  }
}

function parseOrder(value: unknown): CustomerOrder | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row["id"] !== "string" ||
    !UUID.test(row["id"]) ||
    typeof row["restaurant_id"] !== "string" ||
    !UUID.test(row["restaurant_id"]) ||
    typeof row["status"] !== "string" ||
    !STATUSES.has(row["status"] as CustomerOrder["status"]) ||
    typeof row["currency_code"] !== "string" ||
    !isSupportedCurrency(row["currency_code"]) ||
    !isDecimal(row["subtotal"]) ||
    !isDecimal(row["delivery_fee"]) ||
    !isDecimal(row["total"]) ||
    typeof row["created_at"] !== "string" ||
    !Number.isFinite(Date.parse(row["created_at"]))
  ) {
    return null;
  }
  return {
    id: row["id"],
    restaurant_id: row["restaurant_id"],
    status: row["status"] as CustomerOrder["status"],
    currency_code: row["currency_code"] as CurrencyCode,
    subtotal: row["subtotal"],
    delivery_fee: row["delivery_fee"],
    total: row["total"],
    created_at: row["created_at"],
  };
}

export async function fetchCustomerOrderHistory(
  config: AuthConfig,
  userId: string,
  accessToken: string,
  fetcher: typeof fetch = fetch,
): Promise<CustomerOrder[]> {
  if (!UUID.test(userId) || !accessToken.trim()) {
    throw new OrderHistoryError("Sign in to view your order history.", "auth");
  }
  let url: URL;
  try {
    url = new URL("/rest/v1/orders", config.url);
    url.searchParams.set(
      "select",
      "id,restaurant_id,status,currency_code,subtotal::text,delivery_fee::text,total::text,created_at",
    );
    // Explicit user filter reduces accidental over-fetching; RLS remains the actual access control.
    url.searchParams.set("customer_id", `eq.${userId}`);
    url.searchParams.set("order", "created_at.desc,id.desc");
    url.searchParams.set("limit", "50");
  } catch {
    throw new OrderHistoryError("Order history configuration is invalid.", "configuration");
  }

  let response: Response;
  try {
    response = await fetcher(url, {
      method: "GET",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    });
  } catch {
    throw new OrderHistoryError("Network error loading order history.", "network");
  }

  if (response.status === 401 || response.status === 403) {
    throw new OrderHistoryError("Sign in again to view your orders.", "auth", response.status);
  }
  if (!response.ok) {
    throw new OrderHistoryError(
      response.status === 404
        ? "Order history is not available on this backend yet."
        : "The server could not load order history.",
      "server",
      response.status,
    );
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!Array.isArray(payload)) {
    throw new OrderHistoryError(
      "The server returned an invalid order history response.",
      "invalid",
    );
  }
  const parsed = payload.map(parseOrder);
  if (parsed.some((order) => order === null)) {
    throw new OrderHistoryError("The server returned an invalid order record.", "invalid");
  }
  return parsed as CustomerOrder[];
}
