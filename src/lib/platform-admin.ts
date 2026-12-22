import type { AuthConfig } from "@/lib/auth-client";
import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

export type PlatformAdminConfig = AuthConfig & {
  accessToken: string;
  userId: string;
};

export type PlatformAdminRestaurant = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  currency_code: string;
  is_published: boolean;
  created_at: string;
  updated_at: string;
  published_branch_count: number;
  published_category_count: number;
  publishable_menu_item_count: number;
  can_publish: boolean;
};

export type PlatformAdminStatusFilter = "all" | "published" | "unpublished";

export type PlatformAdminUser = {
  user_id: string;
  email: string;
  display_name: string;
  preferred_locale: "ar" | "en";
  is_anonymous: boolean;
  is_platform_admin: boolean;
  created_at: string;
};

export type PlatformAdminUserQuery = {
  search?: string;
  limit?: number;
  offset?: number;
};

export type PlatformRoleAuditAction = "GRANT_ADMIN" | "REVOKE_ADMIN";

export type PlatformAdminOperationalOverview = {
  generated_at: string;
  registered_users: number;
  guest_accounts: number;
  platform_admins: number;
  restaurants_total: number;
  restaurants_published: number;
  restaurants_unpublished: number;
  restaurants_ready_to_publish: number;
  orders_total: number;
  orders_pending: number;
  orders_in_progress: number;
  orders_completed: number;
  orders_cancelled: number;
  orders_last_24h: number;
  orders_delivery: number;
  orders_dine_in: number;
};

export type PlatformRoleAuditEntry = {
  id: number;
  actor_user_id: string;
  target_user_id: string;
  action: PlatformRoleAuditAction;
  occurred_at: string;
};

export type PlatformAdminRestaurantQuery = {
  status?: PlatformAdminStatusFilter;
  search?: string;
  limit?: number;
  offset?: number;
};

export class PlatformAdminError extends Error {
  constructor(
    message: string,
    public readonly code: "configuration" | "auth" | "invalid" | "network" | "server",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "PlatformAdminError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set<PlatformAdminStatusFilter>(["all", "published", "unpublished"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requestUrl(config: PlatformAdminConfig, path: string): URL {
  const origin = getTrustedSupabaseOrigin(config.url, { allowLoopback: true });
  if (
    !origin ||
    !isSupabasePublishableKey(config.publishableKey) ||
    !isAuthenticatedSupabaseUserToken(config.accessToken, config.userId) ||
    !UUID.test(config.userId)
  ) {
    throw new PlatformAdminError(
      "Platform administration requires a trusted Supabase project and a matching user session.",
      "configuration",
    );
  }
  return new URL(path, origin);
}

async function requestJson(
  config: PlatformAdminConfig,
  path: string,
  options: { method?: "GET" | "POST"; body?: Record<string, unknown> } = {},
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const url = requestUrl(config, path);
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
    });
  } catch {
    throw new PlatformAdminError("Could not reach platform administration.", "network");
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
      throw new PlatformAdminError(
        "Platform administrator access is required or your session has expired.",
        "auth",
        response.status,
      );
    }
    if ([400, 409, 422].includes(response.status)) {
      throw new PlatformAdminError(
        "The server rejected the administration request.",
        "invalid",
        response.status,
      );
    }
    throw new PlatformAdminError(
      "Platform administration is temporarily unavailable.",
      "server",
      response.status,
    );
  }
  return payload;
}

// These counts improve review UX; the publication RPC and database triggers revalidate on write.
function parseRestaurant(value: unknown): PlatformAdminRestaurant | null {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    typeof value["slug"] !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value["slug"]) ||
    typeof value["name_ar"] !== "string" ||
    value["name_ar"].length < 1 ||
    value["name_ar"].length > 160 ||
    typeof value["name_en"] !== "string" ||
    value["name_en"].length < 1 ||
    value["name_en"].length > 160 ||
    typeof value["currency_code"] !== "string" ||
    !/^[A-Z]{3}$/.test(value["currency_code"]) ||
    typeof value["is_published"] !== "boolean" ||
    typeof value["created_at"] !== "string" ||
    !Number.isFinite(Date.parse(value["created_at"])) ||
    typeof value["updated_at"] !== "string" ||
    !Number.isFinite(Date.parse(value["updated_at"])) ||
    !Number.isInteger(value["published_branch_count"]) ||
    (value["published_branch_count"] as number) < 0 ||
    !Number.isInteger(value["published_category_count"]) ||
    (value["published_category_count"] as number) < 0 ||
    !Number.isInteger(value["publishable_menu_item_count"]) ||
    (value["publishable_menu_item_count"] as number) < 0 ||
    typeof value["can_publish"] !== "boolean" ||
    value["can_publish"] !==
      ((value["published_branch_count"] as number) > 0 &&
        (value["published_category_count"] as number) > 0 &&
        (value["publishable_menu_item_count"] as number) > 0)
  ) {
    return null;
  }
  return {
    id: value["id"],
    slug: value["slug"],
    name_ar: value["name_ar"],
    name_en: value["name_en"],
    currency_code: value["currency_code"],
    is_published: value["is_published"],
    created_at: value["created_at"],
    updated_at: value["updated_at"],
    published_branch_count: value["published_branch_count"] as number,
    published_category_count: value["published_category_count"] as number,
    publishable_menu_item_count: value["publishable_menu_item_count"] as number,
    can_publish: value["can_publish"],
  };
}

/** The browser can read only its own role; the table's RLS prevents role enumeration. */
export async function isCurrentUserPlatformAdmin(
  config: PlatformAdminConfig,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const url = requestUrl(config, "/rest/v1/user_roles");
  url.searchParams.set("select", "user_id,role");
  url.searchParams.set("user_id", `eq.${config.userId}`);
  url.searchParams.set("role", "eq.admin");
  url.searchParams.set("limit", "1");
  const payload = await requestJson(config, url.toString(), {}, fetcher);
  if (!Array.isArray(payload)) {
    throw new PlatformAdminError("The platform role response is invalid.", "server");
  }
  if (payload.length === 0) return false;
  const row = payload[0];
  if (!isRecord(row) || row["user_id"] !== config.userId || row["role"] !== "admin") {
    throw new PlatformAdminError(
      "The platform role response did not match the current user.",
      "server",
    );
  }
  return true;
}

export async function fetchPlatformAdminRestaurants(
  config: PlatformAdminConfig,
  query: PlatformAdminRestaurantQuery = {},
  fetcher: typeof fetch = fetch,
): Promise<PlatformAdminRestaurant[]> {
  const status = query.status ?? "all";
  const search = (query.search ?? "").trim();
  const limit = query.limit ?? 50;
  const offset = query.offset ?? 0;
  if (
    !STATUSES.has(status) ||
    search.length > 80 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 10000
  ) {
    throw new PlatformAdminError(
      "The restaurant search or pagination values are invalid.",
      "invalid",
    );
  }

  const payload = await requestJson(
    config,
    "/rest/v1/rpc/admin_list_restaurants",
    {
      method: "POST",
      body: {
        p_status: status,
        p_search: search || null,
        p_limit: limit,
        p_offset: offset,
      },
    },
    fetcher,
  );
  if (!Array.isArray(payload)) {
    throw new PlatformAdminError("The platform restaurant response is invalid.", "server");
  }
  const restaurants = payload.map(parseRestaurant);
  if (restaurants.some((restaurant) => restaurant === null)) {
    throw new PlatformAdminError("A platform restaurant record failed validation.", "server");
  }
  return restaurants as PlatformAdminRestaurant[];
}

export async function setPlatformRestaurantPublication(
  config: PlatformAdminConfig,
  restaurantId: string,
  isPublished: boolean,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (!UUID.test(restaurantId) || typeof isPublished !== "boolean") {
    throw new PlatformAdminError(
      "A valid restaurant and publication state are required.",
      "invalid",
    );
  }
  const payload = await requestJson(
    config,
    "/rest/v1/rpc/admin_set_restaurant_publication",
    {
      method: "POST",
      body: { p_restaurant_id: restaurantId, p_is_published: isPublished },
    },
    fetcher,
  );
  if (payload !== true) {
    throw new PlatformAdminError("The server did not confirm the publication change.", "server");
  }
}

function parseUser(value: unknown): PlatformAdminUser | null {
  if (
    !isRecord(value) ||
    typeof value["user_id"] !== "string" ||
    !UUID.test(value["user_id"]) ||
    typeof value["email"] !== "string" ||
    value["email"].length > 320 ||
    typeof value["display_name"] !== "string" ||
    value["display_name"].length > 160 ||
    (value["preferred_locale"] !== "ar" && value["preferred_locale"] !== "en") ||
    typeof value["is_anonymous"] !== "boolean" ||
    typeof value["is_platform_admin"] !== "boolean" ||
    (value["is_anonymous"] && value["is_platform_admin"]) ||
    typeof value["created_at"] !== "string" ||
    !Number.isFinite(Date.parse(value["created_at"]))
  ) {
    return null;
  }
  return {
    user_id: value["user_id"],
    email: value["email"],
    display_name: value["display_name"],
    preferred_locale: value["preferred_locale"],
    is_anonymous: value["is_anonymous"],
    is_platform_admin: value["is_platform_admin"],
    created_at: value["created_at"],
  };
}

export async function fetchPlatformAdminUsers(
  config: PlatformAdminConfig,
  query: PlatformAdminUserQuery = {},
  fetcher: typeof fetch = fetch,
): Promise<PlatformAdminUser[]> {
  const search = (query.search ?? "").trim();
  const limit = query.limit ?? 50;
  const offset = query.offset ?? 0;
  if (
    search.length > 80 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 10000
  ) {
    throw new PlatformAdminError("The user search or pagination values are invalid.", "invalid");
  }

  const payload = await requestJson(
    config,
    "/rest/v1/rpc/admin_list_users",
    {
      method: "POST",
      body: {
        p_search: search || null,
        p_limit: limit,
        p_offset: offset,
      },
    },
    fetcher,
  );
  if (!Array.isArray(payload)) {
    throw new PlatformAdminError("The platform user response is invalid.", "server");
  }
  const users = payload.map(parseUser);
  if (users.some((user) => user === null)) {
    throw new PlatformAdminError("A platform user record failed validation.", "server");
  }
  return users as PlatformAdminUser[];
}

/** Grant or revoke the central platform-admin role. Returns true only when changed. */
export async function setPlatformAdminRole(
  config: PlatformAdminConfig,
  userId: string,
  grant: boolean,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  if (!UUID.test(userId) || typeof grant !== "boolean") {
    throw new PlatformAdminError("A valid user and role action are required.", "invalid");
  }
  const payload = await requestJson(
    config,
    grant ? "/rest/v1/rpc/admin_grant_platform_admin" : "/rest/v1/rpc/admin_revoke_platform_admin",
    {
      method: "POST",
      body: { p_user_id: userId },
    },
    fetcher,
  );
  if (typeof payload !== "boolean") {
    throw new PlatformAdminError("The server did not confirm the role change.", "server");
  }
  return payload;
}

export async function fetchPlatformRoleAudit(
  config: PlatformAdminConfig,
  limit = 20,
  fetcher: typeof fetch = fetch,
): Promise<PlatformRoleAuditEntry[]> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new PlatformAdminError("The audit limit is invalid.", "invalid");
  }
  const url = requestUrl(config, "/rest/v1/platform_role_audit");
  url.searchParams.set("select", "id,actor_user_id,target_user_id,action,occurred_at");
  url.searchParams.set("order", "occurred_at.desc,id.desc");
  url.searchParams.set("limit", String(limit));
  const payload = await requestJson(config, url.toString(), {}, fetcher);
  if (!Array.isArray(payload)) {
    throw new PlatformAdminError("The platform role audit response is invalid.", "server");
  }
  const entries: PlatformRoleAuditEntry[] = [];
  for (const value of payload) {
    if (
      !isRecord(value) ||
      !Number.isInteger(value["id"]) ||
      (value["id"] as number) < 1 ||
      typeof value["actor_user_id"] !== "string" ||
      !UUID.test(value["actor_user_id"]) ||
      typeof value["target_user_id"] !== "string" ||
      !UUID.test(value["target_user_id"]) ||
      (value["action"] !== "GRANT_ADMIN" && value["action"] !== "REVOKE_ADMIN") ||
      typeof value["occurred_at"] !== "string" ||
      !Number.isFinite(Date.parse(value["occurred_at"]))
    ) {
      throw new PlatformAdminError("A platform role audit record failed validation.", "server");
    }
    entries.push({
      id: value["id"] as number,
      actor_user_id: value["actor_user_id"],
      target_user_id: value["target_user_id"],
      action: value["action"],
      occurred_at: value["occurred_at"],
    });
  }
  return entries;
}

const OVERVIEW_COUNTERS = [
  "registered_users",
  "guest_accounts",
  "platform_admins",
  "restaurants_total",
  "restaurants_published",
  "restaurants_unpublished",
  "restaurants_ready_to_publish",
  "orders_total",
  "orders_pending",
  "orders_in_progress",
  "orders_completed",
  "orders_cancelled",
  "orders_last_24h",
  "orders_delivery",
  "orders_dine_in",
] as const;

/** Aggregate, non-personal operational counters for the platform-admin dashboard. */
export async function fetchPlatformAdminOperationalOverview(
  config: PlatformAdminConfig,
  fetcher: typeof fetch = fetch,
): Promise<PlatformAdminOperationalOverview> {
  const payload = await requestJson(
    config,
    "/rest/v1/rpc/admin_operational_overview",
    { method: "POST", body: {} },
    fetcher,
  );
  const row = Array.isArray(payload) ? payload[0] : payload;
  if (
    !isRecord(row) ||
    typeof row["generated_at"] !== "string" ||
    !Number.isFinite(Date.parse(row["generated_at"]))
  ) {
    throw new PlatformAdminError("The operational overview response is invalid.", "server");
  }
  const counters = {} as Record<(typeof OVERVIEW_COUNTERS)[number], number>;
  for (const key of OVERVIEW_COUNTERS) {
    const value = row[key];
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
      throw new PlatformAdminError("An operational overview counter is invalid.", "server");
    }
    counters[key] = value;
  }
  return { generated_at: row["generated_at"], ...counters };
}
