import type { AuthConfig } from "@/lib/auth-client";
import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

export type CustomerOrderConfig = AuthConfig & {
  accessToken: string;
  userId: string;
};

export type OrderFulfillmentType = "delivery" | "dine_in";

export type CustomerOrderStatus =
  "pending" | "accepted" | "preparing" | "ready" | "out_for_delivery" | "completed" | "cancelled";

export type CustomerOrderItem = {
  id: string;
  order_id: string;
  item_name_ar: string;
  item_name_en: string;
  unit_price: string;
  quantity: number;
  line_total: string;
  selected_options: Array<{
    id: string;
    name_ar: string;
    name_en: string;
  }>;
  removed_ingredients: Array<{
    id: string;
    name_ar: string;
    name_en: string;
    allergen_code: string | null;
  }>;
};

export type CustomerOrder = {
  id: string;
  customer_id: string;
  restaurant_id: string;
  branch_id: string;
  payment_method_id: string | null;
  delivery_zone_id: string | null;
  fulfillment_type: OrderFulfillmentType;
  status: CustomerOrderStatus;
  currency_code: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  customer_note: string;
  subtotal: string;
  delivery_fee: string;
  total: string;
  created_at: string;
  updated_at: string;
  currency_minor_units: number;
  items: CustomerOrderItem[];
};

export class CustomerOrderError extends Error {
  constructor(
    message: string,
    public readonly code: "configuration" | "auth" | "network" | "server",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "CustomerOrderError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ORDER_STATUSES = new Set<CustomerOrderStatus>([
  "pending",
  "accepted",
  "preparing",
  "ready",
  "out_for_delivery",
  "completed",
  "cancelled",
]);
const DECIMAL = /^\d+(?:\.\d+)?$/;

export function isCustomerOrderHistoryEnabled(env: {
  VITE_DAWQLY_ORDER_HISTORY_MODE?: string;
}): boolean {
  return env.VITE_DAWQLY_ORDER_HISTORY_MODE?.trim().toLowerCase() === "live";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isDecimal(value: unknown): value is string {
  return typeof value === "string" && value.length <= 128 && DECIMAL.test(value);
}

function requestUrl(config: CustomerOrderConfig, path: string): URL {
  const origin = getTrustedSupabaseOrigin(config.url, { allowLoopback: true });
  if (
    !origin ||
    !isSupabasePublishableKey(config.publishableKey) ||
    !isAuthenticatedSupabaseUserToken(config.accessToken, config.userId) ||
    !UUID.test(config.userId)
  ) {
    throw new CustomerOrderError(
      "Customer order configuration is incomplete or contains a privileged token.",
      "configuration",
    );
  }
  return new URL(path, origin);
}

async function getJson(
  config: CustomerOrderConfig,
  path: string,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(requestUrl(config, path), {
      method: "GET",
      cache: "no-store",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.accessToken}`,
        Accept: "application/json",
      },
      ...(signal ? { signal } : {}),
    });
  } catch {
    if (signal?.aborted) throw new DOMException("Request aborted", "AbortError");
    throw new CustomerOrderError(
      "Could not reach order history. Check your connection.",
      "network",
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new CustomerOrderError(
        "Your session expired or you do not have permission to read these orders.",
        "auth",
        response.status,
      );
    }
    throw new CustomerOrderError(
      "Order history is not available in this environment yet.",
      "server",
      response.status,
    );
  }

  return payload;
}

function parseSelectedOptions(value: unknown): CustomerOrderItem["selected_options"] | null {
  if (!Array.isArray(value)) return null;
  const parsed: CustomerOrderItem["selected_options"] = [];
  for (const option of value) {
    if (
      !isRecord(option) ||
      typeof option["id"] !== "string" ||
      !UUID.test(option["id"]) ||
      typeof option["name_ar"] !== "string" ||
      typeof option["name_en"] !== "string"
    ) {
      return null;
    }
    parsed.push({
      id: option["id"],
      name_ar: option["name_ar"],
      name_en: option["name_en"],
    });
  }
  return parsed;
}

function parseOrder(
  value: unknown,
  userId: string,
): Omit<CustomerOrder, "currency_minor_units" | "items"> | null {
  if (!isRecord(value)) return null;
  const status = value["status"];
  const deliveryZoneId = value["delivery_zone_id"];
  const paymentMethodId = value["payment_method_id"];
  const fulfillmentType = value["fulfillment_type"];
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["customer_id"] !== userId ||
    typeof value["restaurant_id"] !== "string" ||
    !UUID.test(value["restaurant_id"]) ||
    typeof value["branch_id"] !== "string" ||
    !UUID.test(value["branch_id"]) ||
    (paymentMethodId !== null &&
      (typeof paymentMethodId !== "string" || !UUID.test(paymentMethodId))) ||
    (deliveryZoneId !== null &&
      (typeof deliveryZoneId !== "string" || !UUID.test(deliveryZoneId))) ||
    (fulfillmentType !== "delivery" && fulfillmentType !== "dine_in") ||
    (fulfillmentType === "delivery" && deliveryZoneId === null) ||
    (fulfillmentType === "dine_in" &&
      (deliveryZoneId !== null ||
        value["delivery_address"] !== "" ||
        !isDecimal(value["delivery_fee"]) ||
        Number(value["delivery_fee"]) !== 0)) ||
    typeof status !== "string" ||
    !ORDER_STATUSES.has(status as CustomerOrderStatus) ||
    typeof value["currency_code"] !== "string" ||
    !/^[A-Z]{3}$/.test(value["currency_code"]) ||
    typeof value["customer_name"] !== "string" ||
    typeof value["customer_phone"] !== "string" ||
    typeof value["delivery_address"] !== "string" ||
    typeof value["customer_note"] !== "string" ||
    !isDecimal(value["subtotal"]) ||
    !isDecimal(value["delivery_fee"]) ||
    !isDecimal(value["total"]) ||
    typeof value["created_at"] !== "string" ||
    !Number.isFinite(Date.parse(value["created_at"])) ||
    typeof value["updated_at"] !== "string" ||
    !Number.isFinite(Date.parse(value["updated_at"]))
  ) {
    return null;
  }

  return {
    id: value["id"],
    customer_id: value["customer_id"],
    restaurant_id: value["restaurant_id"],
    branch_id: value["branch_id"],
    payment_method_id: paymentMethodId as string | null,
    delivery_zone_id: deliveryZoneId as string | null,
    fulfillment_type: fulfillmentType,
    status: status as CustomerOrderStatus,
    currency_code: value["currency_code"],
    customer_name: value["customer_name"],
    customer_phone: value["customer_phone"],
    delivery_address: value["delivery_address"],
    customer_note: value["customer_note"],
    subtotal: value["subtotal"],
    delivery_fee: value["delivery_fee"],
    total: value["total"],
    created_at: value["created_at"],
    updated_at: value["updated_at"],
  };
}

function parseRemovedIngredients(value: unknown): CustomerOrderItem["removed_ingredients"] | null {
  if (!Array.isArray(value)) return null;
  const parsed: CustomerOrderItem["removed_ingredients"] = [];
  for (const ingredient of value) {
    if (
      !isRecord(ingredient) ||
      typeof ingredient["id"] !== "string" ||
      !UUID.test(ingredient["id"]) ||
      typeof ingredient["name_ar"] !== "string" ||
      typeof ingredient["name_en"] !== "string" ||
      (ingredient["allergen_code"] !== null && typeof ingredient["allergen_code"] !== "string")
    ) {
      return null;
    }
    parsed.push({
      id: ingredient["id"],
      name_ar: ingredient["name_ar"],
      name_en: ingredient["name_en"],
      allergen_code: ingredient["allergen_code"] as string | null,
    });
  }
  return parsed;
}

function parseOrderItem(value: unknown, orderIds: Set<string>): CustomerOrderItem | null {
  if (!isRecord(value)) return null;
  const options = parseSelectedOptions(value["selected_options"]);
  const removedIngredients = parseRemovedIngredients(value["removed_ingredients"]);
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    typeof value["order_id"] !== "string" ||
    !orderIds.has(value["order_id"]) ||
    typeof value["item_name_ar"] !== "string" ||
    typeof value["item_name_en"] !== "string" ||
    !isDecimal(value["unit_price"]) ||
    !Number.isInteger(value["quantity"]) ||
    (value["quantity"] as number) < 1 ||
    (value["quantity"] as number) > 50 ||
    !isDecimal(value["line_total"]) ||
    options === null ||
    removedIngredients === null
  ) {
    return null;
  }
  return {
    id: value["id"],
    order_id: value["order_id"],
    item_name_ar: value["item_name_ar"],
    item_name_en: value["item_name_en"],
    unit_price: value["unit_price"],
    quantity: value["quantity"] as number,
    line_total: value["line_total"],
    selected_options: options,
    removed_ingredients: removedIngredients,
  };
}

export async function fetchCustomerOrderHistory(
  config: CustomerOrderConfig,
  options: { limit?: number; signal?: AbortSignal } = {},
  fetcher: typeof fetch = fetch,
): Promise<CustomerOrder[]> {
  const limit = Number.isInteger(options.limit)
    ? Math.min(50, Math.max(1, options.limit ?? 20))
    : 20;
  const orderUrl = requestUrl(config, "/rest/v1/orders");
  orderUrl.searchParams.set(
    "select",
    "id,customer_id,restaurant_id,branch_id,payment_method_id,delivery_zone_id,fulfillment_type,status,currency_code,customer_name,customer_phone,delivery_address,customer_note,subtotal::text,delivery_fee::text,total::text,created_at,updated_at",
  );
  orderUrl.searchParams.set("customer_id", "eq." + config.userId);
  orderUrl.searchParams.set("order", "created_at.desc,id.desc");
  orderUrl.searchParams.set("limit", String(limit));

  const rawOrders = await getJson(
    config,
    orderUrl.pathname + orderUrl.search,
    fetcher,
    options.signal,
  );
  if (!Array.isArray(rawOrders)) {
    throw new CustomerOrderError("The order service returned an unexpected response.", "server");
  }
  const orders = rawOrders.map((row) => parseOrder(row, config.userId));
  if (orders.some((order) => order === null)) {
    throw new CustomerOrderError("The order service returned an invalid order record.", "server");
  }
  const safeOrders = orders as Array<Omit<CustomerOrder, "currency_minor_units" | "items">>;
  if (safeOrders.length === 0) return [];

  const orderIds = new Set(safeOrders.map((order) => order.id));
  const itemUrl = requestUrl(config, "/rest/v1/order_items");
  itemUrl.searchParams.set(
    "select",
    "id,order_id,item_name_ar,item_name_en,unit_price::text,quantity,selected_options,removed_ingredients,line_total::text",
  );
  itemUrl.searchParams.set("order_id", `in.(${[...orderIds].join(",")})`);
  itemUrl.searchParams.set("order", "order_id.asc,id.asc");

  const currencyCodes = [...new Set(safeOrders.map((order) => order.currency_code))];
  const currencyUrl = requestUrl(config, "/rest/v1/currencies");
  currencyUrl.searchParams.set("select", "code,minor_units");
  currencyUrl.searchParams.set("code", `in.(${currencyCodes.join(",")})`);

  const [rawItems, rawCurrencies] = await Promise.all([
    getJson(config, itemUrl.pathname + itemUrl.search, fetcher, options.signal),
    getJson(config, currencyUrl.pathname + currencyUrl.search, fetcher, options.signal),
  ]);
  if (!Array.isArray(rawItems) || !Array.isArray(rawCurrencies)) {
    throw new CustomerOrderError("The order service returned an unexpected response.", "server");
  }

  const items = rawItems.map((row) => parseOrderItem(row, orderIds));
  if (items.some((item) => item === null)) {
    throw new CustomerOrderError("The order service returned an invalid item record.", "server");
  }

  const minorUnits = new Map<string, number>();
  for (const currency of rawCurrencies) {
    if (
      !isRecord(currency) ||
      typeof currency["code"] !== "string" ||
      !/^[A-Z]{3}$/.test(currency["code"]) ||
      !Number.isInteger(currency["minor_units"]) ||
      (currency["minor_units"] as number) < 0 ||
      (currency["minor_units"] as number) > 4
    ) {
      throw new CustomerOrderError("Currency metadata for order history is invalid.", "server");
    }
    minorUnits.set(currency["code"], currency["minor_units"] as number);
  }

  const itemsByOrder = new Map<string, CustomerOrderItem[]>();
  for (const item of items as CustomerOrderItem[]) {
    const existing = itemsByOrder.get(item.order_id) ?? [];
    existing.push(item);
    itemsByOrder.set(item.order_id, existing);
  }

  return safeOrders.map((order) => {
    const currencyMinorUnits = minorUnits.get(order.currency_code);
    if (currencyMinorUnits === undefined) {
      throw new CustomerOrderError("Currency metadata for an order is unavailable.", "server");
    }
    return {
      ...order,
      currency_minor_units: currencyMinorUnits,
      items: itemsByOrder.get(order.id) ?? [],
    };
  });
}
