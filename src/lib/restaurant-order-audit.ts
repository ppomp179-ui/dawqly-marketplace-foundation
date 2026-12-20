import type { AuthConfig } from "@/lib/auth-client";
import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

export type RestaurantAuditedOrderStatus =
  | "pending"
  | "accepted"
  | "preparing"
  | "ready"
  | "out_for_delivery"
  | "completed"
  | "cancelled";

export type RestaurantOrderAuditEvent = {
  id: string;
  restaurant_id: string;
  actor_user_id: string | null;
  entity_id: string;
  previous_status: RestaurantAuditedOrderStatus;
  new_status: RestaurantAuditedOrderStatus;
  actor_role: string;
  occurred_at: string;
};

export type RestaurantOrderAuditConfig = AuthConfig & {
  accessToken: string;
  userId: string;
};

export class RestaurantOrderAuditError extends Error {
  constructor(
    message: string,
    public readonly code: "configuration" | "invalid" | "auth" | "network" | "server",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "RestaurantOrderAuditError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set<RestaurantAuditedOrderStatus>([
  "pending",
  "accepted",
  "preparing",
  "ready",
  "out_for_delivery",
  "completed",
  "cancelled",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength;
}

function validateConfig(config: RestaurantOrderAuditConfig): URL {
  const origin = getTrustedSupabaseOrigin(config.url, { allowLoopback: true });
  if (
    !origin ||
    !isSupabasePublishableKey(config.publishableKey) ||
    !isAuthenticatedSupabaseUserToken(config.accessToken, config.userId) ||
    !UUID.test(config.userId)
  ) {
    throw new RestaurantOrderAuditError(
      "Restaurant audit configuration is incomplete or contains a privileged token.",
      "configuration",
    );
  }
  return origin;
}

function parseEvent(
  value: Record<string, unknown>,
  restaurantId: string,
): RestaurantOrderAuditEvent {
  const details = value["details"];
  const actorId = value["actor_user_id"];
  const previousStatus = isRecord(details) ? details["previous_status"] : null;
  const newStatus = isRecord(details) ? details["new_status"] : null;
  const actorRole = isRecord(details) ? details["actor_role"] : null;
  const rawId = value["id"];
  const id =
    typeof rawId === "string" && /^\d{1,20}$/.test(rawId)
      ? rawId
      : typeof rawId === "number" && Number.isSafeInteger(rawId) && rawId > 0
        ? String(rawId)
        : null;

  if (
    !id ||
    value["restaurant_id"] !== restaurantId ||
    value["entity_type"] !== "order_status" ||
    typeof value["entity_id"] !== "string" ||
    !UUID.test(value["entity_id"]) ||
    value["action"] !== "UPDATE" ||
    (actorId !== null && (typeof actorId !== "string" || !UUID.test(actorId))) ||
    typeof previousStatus !== "string" ||
    !STATUSES.has(previousStatus as RestaurantAuditedOrderStatus) ||
    typeof newStatus !== "string" ||
    !STATUSES.has(newStatus as RestaurantAuditedOrderStatus) ||
    !isText(actorRole, 80) ||
    !isText(value["occurred_at"], 64) ||
    !Number.isFinite(Date.parse(value["occurred_at"]))
  ) {
    throw new RestaurantOrderAuditError(
      "An order audit event failed response or tenant validation.",
      "server",
    );
  }

  return {
    id,
    restaurant_id: restaurantId,
    actor_user_id: actorId as string | null,
    entity_id: value["entity_id"],
    previous_status: previousStatus as RestaurantAuditedOrderStatus,
    new_status: newStatus as RestaurantAuditedOrderStatus,
    actor_role: actorRole,
    occurred_at: value["occurred_at"],
  };
}

export async function fetchRestaurantOrderAuditEvents(
  config: RestaurantOrderAuditConfig,
  restaurantId: string,
  options: { limit?: number; signal?: AbortSignal } = {},
  fetcher: typeof fetch = fetch,
): Promise<RestaurantOrderAuditEvent[]> {
  if (!UUID.test(restaurantId)) {
    throw new RestaurantOrderAuditError("Invalid restaurant identifier.", "invalid");
  }

  const limit = Number.isInteger(options.limit)
    ? Math.min(100, Math.max(1, options.limit ?? 30))
    : 30;
  const url = new URL("/rest/v1/audit_events", validateConfig(config));
  url.searchParams.set(
    "select",
    "id,restaurant_id,actor_user_id,entity_type,entity_id,action,details,occurred_at",
  );
  url.searchParams.set("restaurant_id", `eq.${restaurantId}`);
  url.searchParams.set("entity_type", "eq.order_status");
  url.searchParams.set("order", "occurred_at.desc,id.desc");
  url.searchParams.set("limit", String(limit));

  let response: Response;
  try {
    response = await fetcher(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.accessToken}`,
        Accept: "application/json",
      },
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch {
    if (options.signal?.aborted) throw new DOMException("Request aborted", "AbortError");
    throw new RestaurantOrderAuditError(
      "Could not reach the restaurant audit service.",
      "network",
    );
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new RestaurantOrderAuditError(
        "Your session expired or this account cannot read restaurant audit events.",
        "auth",
        response.status,
      );
    }
    throw new RestaurantOrderAuditError(
      "The restaurant audit service rejected the request.",
      "server",
      response.status,
    );
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!Array.isArray(payload) || payload.length > limit || payload.some((row) => !isRecord(row))) {
    throw new RestaurantOrderAuditError("The restaurant audit response is invalid.", "server");
  }

  return payload.map((row) => parseEvent(row, restaurantId));
}
