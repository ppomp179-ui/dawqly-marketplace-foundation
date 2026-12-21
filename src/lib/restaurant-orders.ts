import type { AuthConfig } from "@/lib/auth-client";
import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

export type RestaurantOrderStatus =
  "pending" | "accepted" | "preparing" | "ready" | "out_for_delivery" | "completed" | "cancelled";

export type RestaurantOrderOption = {
  id: string;
  name_ar: string;
  name_en: string;
  price_delta?: string;
};

export type RestaurantOrderRemovedIngredient = {
  id: string;
  name_ar: string;
  name_en: string;
  allergen_code: string | null;
};

export type RestaurantOrderItem = {
  id: string;
  order_id: string;
  menu_item_id: string | null;
  item_name_ar: string;
  item_name_en: string;
  unit_price: string;
  quantity: number;
  selected_options: RestaurantOrderOption[];
  removed_ingredients: RestaurantOrderRemovedIngredient[];
  line_total: string;
};

export type RestaurantOrder = {
  id: string;
  restaurant_id: string;
  branch_id: string;
  delivery_zone_id: string | null;
  fulfillment_type: "delivery" | "dine_in";
  status: RestaurantOrderStatus;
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
  items: RestaurantOrderItem[];
};

export type RestaurantOrderConfig = AuthConfig & {
  accessToken: string;
  userId: string;
};

export class RestaurantOrderError extends Error {
  constructor(
    message: string,
    public readonly code: "disabled" | "configuration" | "invalid" | "auth" | "network" | "server",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "RestaurantOrderError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DECIMAL = /^\d+(?:\.\d+)?$/;
const STATUSES = new Set<RestaurantOrderStatus>([
  "pending",
  "accepted",
  "preparing",
  "ready",
  "out_for_delivery",
  "completed",
  "cancelled",
]);

const TRANSITIONS: Record<RestaurantOrderStatus, RestaurantOrderStatus[]> = {
  pending: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["out_for_delivery"],
  out_for_delivery: ["completed"],
  completed: [],
  cancelled: [],
};

export function isRestaurantOrdersEnabled(env: {
  VITE_DAWQLY_RESTAURANT_ORDERS_MODE?: string;
}): boolean {
  return env.VITE_DAWQLY_RESTAURANT_ORDERS_MODE?.trim().toLowerCase() === "live";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length <= maxLength;
}

function validateConfig(config: RestaurantOrderConfig): URL {
  const origin = getTrustedSupabaseOrigin(config.url, { allowLoopback: true });
  if (
    !origin ||
    !isSupabasePublishableKey(config.publishableKey) ||
    !isAuthenticatedSupabaseUserToken(config.accessToken, config.userId) ||
    !UUID.test(config.userId)
  ) {
    throw new RestaurantOrderError(
      "Restaurant order configuration is incomplete or contains a privileged token.",
      "configuration",
    );
  }
  return origin;
}

function requestUrl(config: RestaurantOrderConfig, resource: string): URL {
  return new URL(resource, validateConfig(config));
}

async function requestJson(
  config: RestaurantOrderConfig,
  resource: string,
  options: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
    signal?: AbortSignal | undefined;
  } = {},
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const url = requestUrl(config, resource);
  let response: Response;
  try {
    response = await fetcher(url, {
      method: options.method ?? "GET",
      cache: "no-store",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.accessToken}`,
        Accept: "application/json",
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch {
    if (options.signal?.aborted) throw new DOMException("Request aborted", "AbortError");
    throw new RestaurantOrderError("Could not reach the restaurant order service.", "network");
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
      throw new RestaurantOrderError(
        "Your session expired or your role cannot perform this action.",
        "auth",
        response.status,
      );
    }
    throw new RestaurantOrderError(
      "The restaurant order service rejected the request.",
      "server",
      response.status,
    );
  }
  return payload;
}

function requireRows(value: unknown, label: string): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some((row) => !isRecord(row))) {
    throw new RestaurantOrderError(`The ${label} response is invalid.`, "server");
  }
  return value;
}

function isValidDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function parseOrder(
  value: Record<string, unknown>,
  restaurantId: string,
): Omit<RestaurantOrder, "currency_minor_units" | "items"> {
  const status = value["status"];
  const zoneId = value["delivery_zone_id"];
  const fulfillmentType = value["fulfillment_type"];
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    typeof value["branch_id"] !== "string" ||
    !UUID.test(value["branch_id"]) ||
    (zoneId !== null && (typeof zoneId !== "string" || !UUID.test(zoneId))) ||
    (fulfillmentType !== "delivery" && fulfillmentType !== "dine_in") ||
    (fulfillmentType === "delivery" && zoneId === null) ||
    (fulfillmentType === "dine_in" &&
      (zoneId !== null ||
        value["delivery_address"] !== "" ||
        !isText(value["delivery_fee"], 128) ||
        !DECIMAL.test(value["delivery_fee"]) ||
        Number(value["delivery_fee"]) !== 0)) ||
    typeof status !== "string" ||
    !STATUSES.has(status as RestaurantOrderStatus) ||
    typeof value["currency_code"] !== "string" ||
    !/^[A-Z]{3}$/.test(value["currency_code"]) ||
    !isText(value["customer_name"], 160) ||
    !isText(value["customer_phone"], 40) ||
    !isText(value["delivery_address"], 500) ||
    !isText(value["customer_note"], 1000) ||
    !isText(value["subtotal"], 128) ||
    !DECIMAL.test(value["subtotal"]) ||
    !isText(value["delivery_fee"], 128) ||
    !DECIMAL.test(value["delivery_fee"]) ||
    !isText(value["total"], 128) ||
    !DECIMAL.test(value["total"]) ||
    !isValidDate(value["created_at"]) ||
    !isValidDate(value["updated_at"])
  ) {
    throw new RestaurantOrderError("An order record failed validation or tenant checks.", "server");
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    branch_id: value["branch_id"],
    delivery_zone_id: zoneId as string | null,
    fulfillment_type: fulfillmentType,
    status: status as RestaurantOrderStatus,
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

function parseOptions(value: unknown): RestaurantOrderOption[] | null {
  if (!Array.isArray(value)) return null;
  const parsed: RestaurantOrderOption[] = [];
  for (const option of value) {
    if (
      !isRecord(option) ||
      typeof option["id"] !== "string" ||
      !UUID.test(option["id"]) ||
      !isText(option["name_ar"], 160) ||
      !isText(option["name_en"], 160)
    ) {
      return null;
    }
    const row: RestaurantOrderOption = {
      id: option["id"],
      name_ar: option["name_ar"],
      name_en: option["name_en"],
    };
    if (option["price_delta"] !== undefined) {
      const delta = option["price_delta"];
      if (typeof delta === "string" && DECIMAL.test(delta)) {
        row.price_delta = delta;
      } else if (typeof delta === "number" && Number.isFinite(delta) && delta >= 0) {
        row.price_delta = String(delta);
      } else {
        return null;
      }
    }
    parsed.push(row);
  }
  return parsed;
}

function parseRemovedIngredients(value: unknown): RestaurantOrderRemovedIngredient[] | null {
  if (!Array.isArray(value)) return null;
  const parsed: RestaurantOrderRemovedIngredient[] = [];
  for (const ingredient of value) {
    if (
      !isRecord(ingredient) ||
      typeof ingredient["id"] !== "string" ||
      !UUID.test(ingredient["id"]) ||
      !isText(ingredient["name_ar"], 160) ||
      !isText(ingredient["name_en"], 160) ||
      (ingredient["allergen_code"] !== null &&
        !isText(ingredient["allergen_code"], 80))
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

function parseItem(
  value: Record<string, unknown>,
  restaurantId: string,
  orderIds: Set<string>,
): RestaurantOrderItem {
  const options = parseOptions(value["selected_options"]);
  const removedIngredients = parseRemovedIngredients(value["removed_ingredients"]);
  const menuItemId = value["menu_item_id"];
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    typeof value["order_id"] !== "string" ||
    !orderIds.has(value["order_id"]) ||
    (menuItemId !== null && (typeof menuItemId !== "string" || !UUID.test(menuItemId))) ||
    !isText(value["item_name_ar"], 160) ||
    !isText(value["item_name_en"], 160) ||
    !isText(value["unit_price"], 128) ||
    !DECIMAL.test(value["unit_price"]) ||
    !Number.isInteger(value["quantity"]) ||
    (value["quantity"] as number) < 1 ||
    (value["quantity"] as number) > 50 ||
    !isText(value["line_total"], 128) ||
    !DECIMAL.test(value["line_total"]) ||
    options === null ||
    removedIngredients === null ||
    value["restaurant_id"] !== restaurantId
  ) {
    throw new RestaurantOrderError("An order item failed validation or tenant checks.", "server");
  }
  return {
    id: value["id"],
    order_id: value["order_id"],
    menu_item_id: menuItemId as string | null,
    item_name_ar: value["item_name_ar"],
    item_name_en: value["item_name_en"],
    unit_price: value["unit_price"],
    quantity: value["quantity"] as number,
    selected_options: options,
    removed_ingredients: removedIngredients,
    line_total: value["line_total"],
  };
}

export async function fetchRestaurantOrders(
  config: RestaurantOrderConfig,
  restaurantId: string,
  options: { limit?: number; signal?: AbortSignal } = {},
  fetcher: typeof fetch = fetch,
): Promise<RestaurantOrder[]> {
  if (!UUID.test(restaurantId)) {
    throw new RestaurantOrderError("Invalid restaurant identifier.", "invalid");
  }
  const limit = Number.isInteger(options.limit)
    ? Math.min(100, Math.max(1, options.limit ?? 50))
    : 50;
  const ordersUrl = requestUrl(config, "/rest/v1/orders");
  ordersUrl.searchParams.set(
    "select",
    "id,restaurant_id,branch_id,delivery_zone_id,fulfillment_type,status,currency_code,customer_name,customer_phone,delivery_address,customer_note,subtotal::text,delivery_fee::text,total::text,created_at,updated_at",
  );
  ordersUrl.searchParams.set("restaurant_id", `eq.${restaurantId}`);
  ordersUrl.searchParams.set("order", "created_at.desc,id.desc");
  ordersUrl.searchParams.set("limit", String(limit));

  const rawOrders = await requestJson(
    config,
    ordersUrl.pathname + ordersUrl.search,
    { signal: options.signal },
    fetcher,
  );
  const orderRows = requireRows(rawOrders, "orders");
  const orders = orderRows.map((row) => parseOrder(row, restaurantId));
  if (orders.length === 0) return [];

  const orderIds = new Set(orders.map((order) => order.id));
  const itemsUrl = requestUrl(config, "/rest/v1/order_items");
  itemsUrl.searchParams.set(
    "select",
    "id,restaurant_id,order_id,menu_item_id,item_name_ar,item_name_en,unit_price::text,quantity,selected_options,removed_ingredients,line_total::text",
  );
  itemsUrl.searchParams.set("restaurant_id", `eq.${restaurantId}`);
  itemsUrl.searchParams.set("order_id", `in.(${[...orderIds].join(",")})`);
  itemsUrl.searchParams.set("order", "order_id.asc,id.asc");

  const currencyCodes = [...new Set(orders.map((order) => order.currency_code))];
  const currencyUrl = requestUrl(config, "/rest/v1/currencies");
  currencyUrl.searchParams.set("select", "code,minor_units");
  currencyUrl.searchParams.set("code", `in.(${currencyCodes.join(",")})`);

  const [rawItems, rawCurrencies] = await Promise.all([
    requestJson(config, itemsUrl.pathname + itemsUrl.search, { signal: options.signal }, fetcher),
    requestJson(
      config,
      currencyUrl.pathname + currencyUrl.search,
      { signal: options.signal },
      fetcher,
    ),
  ]);
  const itemRows = requireRows(rawItems, "order items");
  const currencyRows = requireRows(rawCurrencies, "order currencies");
  const items = itemRows.map((row) => parseItem(row, restaurantId, orderIds));

  const minorUnits = new Map<string, number>();
  for (const currency of currencyRows) {
    if (
      typeof currency["code"] !== "string" ||
      !/^[A-Z]{3}$/.test(currency["code"]) ||
      !Number.isInteger(currency["minor_units"]) ||
      (currency["minor_units"] as number) < 0 ||
      (currency["minor_units"] as number) > 4
    ) {
      throw new RestaurantOrderError("Order currency metadata is invalid.", "server");
    }
    minorUnits.set(currency["code"], currency["minor_units"] as number);
  }

  const itemsByOrder = new Map<string, RestaurantOrderItem[]>();
  for (const item of items) {
    const existing = itemsByOrder.get(item.order_id) ?? [];
    existing.push(item);
    itemsByOrder.set(item.order_id, existing);
  }

  return orders.map((order) => {
    const currencyMinorUnits = minorUnits.get(order.currency_code);
    if (currencyMinorUnits === undefined) {
      throw new RestaurantOrderError("Currency metadata for this order is unavailable.", "server");
    }
    return {
      ...order,
      currency_minor_units: currencyMinorUnits,
      items: itemsByOrder.get(order.id) ?? [],
    };
  });
}

export function canTransitionRestaurantOrder(
  current: RestaurantOrderStatus,
  next: RestaurantOrderStatus,
  fulfillmentType: "delivery" | "dine_in" = "delivery",
): boolean {
  if (current === "ready") {
    return fulfillmentType === "dine_in" ? next === "completed" : next === "out_for_delivery";
  }
  return TRANSITIONS[current].includes(next);
}

export async function transitionRestaurantOrder(
  config: RestaurantOrderConfig,
  orderId: string,
  currentStatus: RestaurantOrderStatus,
  nextStatus: RestaurantOrderStatus,
  fetcher: typeof fetch = fetch,
  fulfillmentType: "delivery" | "dine_in" = "delivery",
): Promise<void> {
  if (!UUID.test(orderId)) {
    throw new RestaurantOrderError("Invalid order identifier.", "invalid");
  }
  if (!canTransitionRestaurantOrder(currentStatus, nextStatus, fulfillmentType)) {
    throw new RestaurantOrderError("This order status transition is not allowed.", "invalid");
  }
  const payload = await requestJson(
    config,
    "/rest/v1/rpc/transition_order_status",
    {
      method: "POST",
      body: { p_order_id: orderId, p_next_status: nextStatus },
    },
    fetcher,
  );
  if (payload !== null) {
    throw new RestaurantOrderError(
      "The order status service returned an unexpected response.",
      "server",
    );
  }
}
