import { isCatalogImagePath } from "@/lib/catalog-image-storage";
import { isLocationId, type LocationId } from "@/lib/i18n";
import type { AuthConfig } from "@/lib/auth-client";
import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

export type RestaurantWorkspaceConfig = AuthConfig & {
  accessToken: string;
  userId: string;
};

export type RestaurantRole = "owner" | "manager" | "editor";

export type WorkspaceRestaurant = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  currency_code: string;
  cover_image_path: string | null;
  currency_minor_units: number;
  is_published: boolean;
  role: RestaurantRole;
  branches: WorkspaceBranch[];
  businessHours: WorkspaceBusinessHour[];
  deliveryZones: WorkspaceDeliveryZone[];
  categories: WorkspaceCategory[];
  ingredients: WorkspaceIngredient[];
  menuItems: WorkspaceMenuItem[];
};

export type WorkspaceBranch = {
  id: string;
  restaurant_id: string;
  name_ar: string;
  name_en: string;
  public_address_ar: string;
  public_address_en: string;
  timezone: string;
  service_area: LocationId | null;
  is_published: boolean;
  accepts_dine_in: boolean;
};

export type WorkspaceBusinessHour = {
  id: string;
  restaurant_id: string;
  branch_id: string;
  weekday: number;
  opens_at: string;
  closes_at: string;
  closes_next_day: boolean;
  is_published: boolean;
};

export type WorkspaceDeliveryZone = {
  id: string;
  restaurant_id: string;
  branch_id: string;
  name_ar: string;
  name_en: string;
  delivery_fee: string;
  minimum_order: string;
  is_published: boolean;
};

export type WorkspaceCategory = {
  id: string;
  restaurant_id: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
  is_published: boolean;
};

export type WorkspaceMenuItem = {
  id: string;
  restaurant_id: string;
  category_id: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  image_path: string | null;
  price: string;
  is_available: boolean;
  sort_order: number;
  is_published: boolean;
  modifier_groups: WorkspaceMenuItemModifierGroup[];
  ingredients: WorkspaceMenuItemIngredient[];
};

export type WorkspaceIngredient = {
  id: string;
  restaurant_id: string;
  name_ar: string;
  name_en: string;
  allergen_code: string | null;
  is_published: boolean;
};

export type WorkspaceMenuItemIngredient = {
  id: string;
  restaurant_id: string;
  menu_item_id: string;
  ingredient_id: string;
  is_removable: boolean;
  is_published: boolean;
  ingredient: WorkspaceIngredient;
};

export type WorkspaceModifierOption = {
  id: string;
  restaurant_id: string;
  modifier_group_id: string;
  name_ar: string;
  name_en: string;
  price_delta: string;
  is_available: boolean;
  is_published: boolean;
};

export type WorkspaceModifierGroup = {
  id: string;
  restaurant_id: string;
  name_ar: string;
  name_en: string;
  min_selections: number;
  max_selections: number;
  is_published: boolean;
  options: WorkspaceModifierOption[];
};

export type WorkspaceMenuItemModifierGroup = {
  id: string;
  restaurant_id: string;
  menu_item_id: string;
  modifier_group_id: string;
  sort_order: number;
  is_published: boolean;
  group: WorkspaceModifierGroup;
};

export type WorkspaceData = {
  restaurants: WorkspaceRestaurant[];
};

export type WorkspaceCurrency = {
  code: string;
  minor_units: number;
};

export type CreateRestaurantInput = {
  slug: string;
  name_ar: string;
  name_en: string;
  currency_code: string;
};

export type BranchInput = {
  name_ar: string;
  name_en: string;
  public_address_ar?: string;
  public_address_en?: string;
  timezone?: string;
  service_area?: LocationId;
  is_published?: boolean;
  accepts_dine_in?: boolean;
};

export type BusinessHourInput = {
  branch_id: string;
  weekday: number;
  opens_at: string;
  closes_at: string;
  closes_next_day: boolean;
  is_published?: boolean;
};

export type DeliveryZoneInput = {
  branch_id: string;
  name_ar: string;
  name_en: string;
  delivery_fee: string;
  minimum_order: string;
  is_published?: boolean;
};

export type CategoryInput = {
  name_ar: string;
  name_en: string;
  sort_order?: number;
  is_published?: boolean;
};

export type MenuItemInput = {
  category_id: string;
  name_ar: string;
  name_en: string;
  description_ar?: string;
  description_en?: string;
  price: string;
  sort_order?: number;
  is_available?: boolean;
  is_published?: boolean;
};

export type ModifierGroupInput = {
  name_ar: string;
  name_en: string;
  min_selections: number;
  max_selections: number;
  is_published?: boolean;
};

export type ModifierOptionInput = {
  name_ar: string;
  name_en: string;
  price_delta: string;
  is_available?: boolean;
  is_published?: boolean;
};

export type IngredientInput = {
  name_ar: string;
  name_en: string;
  allergen_code?: string | null;
  is_published?: boolean;
};

export class RestaurantWorkspaceError extends Error {
  constructor(
    message: string,
    public readonly code: "configuration" | "invalid" | "auth" | "network" | "server" | "not-found",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "RestaurantWorkspaceError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DECIMAL = /^\d+(?:\.\d+)?$/;
const ROLE_SET = new Set<RestaurantRole>(["owner", "manager", "editor"]);
const WORKSPACE_LIMIT = 100;
const RECORD_LIMIT = 500;

export function isRestaurantAuthEnabled(env: { VITE_DAWQLY_AUTH_MODE?: string }): boolean {
  return env.VITE_DAWQLY_AUTH_MODE?.trim().toLowerCase() === "live";
}

type FetchOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
  signal?: AbortSignal | undefined;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isText(value: unknown, maxLength = 500): value is string {
  return typeof value === "string" && value.length <= maxLength;
}

function validateConfig(config: RestaurantWorkspaceConfig): URL {
  const origin = getTrustedSupabaseOrigin(config.url, { allowLoopback: true });
  if (
    !origin ||
    !isSupabasePublishableKey(config.publishableKey) ||
    !isAuthenticatedSupabaseUserToken(config.accessToken, config.userId) ||
    !UUID.test(config.userId)
  ) {
    throw new RestaurantWorkspaceError(
      "Restaurant workspace configuration is incomplete or contains a privileged token.",
      "configuration",
    );
  }
  return origin;
}

function endpoint(
  config: RestaurantWorkspaceConfig,
  table: string,
  filters: Record<string, string>,
) {
  const url = new URL(`/rest/v1/${table}`, validateConfig(config));
  for (const [key, value] of Object.entries(filters)) url.searchParams.set(key, value);
  return url;
}

async function request(
  config: RestaurantWorkspaceConfig,
  table: string,
  filters: Record<string, string>,
  options: FetchOptions = {},
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  // Validate configuration before the network boundary so configuration errors
  // are not incorrectly reported as transient network failures.
  const url = endpoint(config, table, filters);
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
        ...(options.body === undefined ? {} : { Prefer: "return=representation" }),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch {
    if (options.signal?.aborted) throw new DOMException("Request aborted", "AbortError");
    throw new RestaurantWorkspaceError("Could not reach the restaurant workspace.", "network");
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
      throw new RestaurantWorkspaceError(
        "Your session expired or your restaurant role does not permit this action.",
        "auth",
        response.status,
      );
    }
    if (response.status === 404) {
      throw new RestaurantWorkspaceError(
        "The requested restaurant record was not found.",
        "not-found",
        404,
      );
    }
    if ([400, 409, 422].includes(response.status)) {
      throw new RestaurantWorkspaceError(
        "The server rejected the supplied restaurant data.",
        "invalid",
        response.status,
      );
    }
    throw new RestaurantWorkspaceError(
      "The restaurant workspace returned an error.",
      "server",
      response.status,
    );
  }
  return payload;
}

function requireRows(value: unknown, label: string): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some((row) => !isRecord(row))) {
    throw new RestaurantWorkspaceError(`The ${label} response is invalid.`, "server");
  }
  return value;
}

function parseMembership(
  value: Record<string, unknown>,
  userId: string,
): { restaurant_id: string; role: RestaurantRole } {
  const restaurantId = value["restaurant_id"];
  const role = value["role"];
  if (
    value["user_id"] !== userId ||
    typeof restaurantId !== "string" ||
    !UUID.test(restaurantId) ||
    typeof role !== "string" ||
    !ROLE_SET.has(role as RestaurantRole)
  ) {
    throw new RestaurantWorkspaceError(
      "A restaurant membership failed identity validation.",
      "server",
    );
  }
  return { restaurant_id: restaurantId, role: role as RestaurantRole };
}

function parseRestaurant(
  value: Record<string, unknown>,
  role: RestaurantRole,
): Omit<
  WorkspaceRestaurant,
  | "currency_minor_units"
  | "branches"
  | "businessHours"
  | "deliveryZones"
  | "categories"
  | "ingredients"
  | "menuItems"
> {
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    !isText(value["slug"], 120) ||
    !isText(value["name_ar"], 160) ||
    !isText(value["name_en"], 160) ||
    !isText(value["description_ar"], 2000) ||
    !isText(value["description_en"], 2000) ||
    (value["cover_image_path"] !== null &&
      !isCatalogImagePath(value["cover_image_path"], String(value["id"]), "restaurant-cover")) ||
    typeof value["currency_code"] !== "string" ||
    !/^[A-Z]{3}$/.test(value["currency_code"]) ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError("A restaurant record failed validation.", "server");
  }
  return {
    id: value["id"],
    slug: value["slug"],
    name_ar: value["name_ar"],
    name_en: value["name_en"],
    description_ar: value["description_ar"],
    description_en: value["description_en"],
    currency_code: value["currency_code"],
    cover_image_path: value["cover_image_path"] as string | null,
    is_published: value["is_published"],
    role,
  };
}

function parseBranch(value: Record<string, unknown>, restaurantId: string): WorkspaceBranch {
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    !isText(value["name_ar"], 160) ||
    !isText(value["name_en"], 160) ||
    !isText(value["public_address_ar"], 500) ||
    !isText(value["public_address_en"], 500) ||
    !isText(value["timezone"], 64) ||
    (value["service_area"] !== undefined &&
      value["service_area"] !== null &&
      (typeof value["service_area"] !== "string" || !isLocationId(value["service_area"]))) ||
    typeof value["is_published"] !== "boolean" ||
    typeof value["accepts_dine_in"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError("A branch record failed tenant validation.", "server");
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    name_ar: value["name_ar"],
    name_en: value["name_en"],
    public_address_ar: value["public_address_ar"],
    public_address_en: value["public_address_en"],
    timezone: value["timezone"],
    service_area:
      value["service_area"] === undefined ? null : (value["service_area"] as LocationId | null),
    is_published: value["is_published"],
    accepts_dine_in: value["accepts_dine_in"],
  };
}

function normalizeClockTime(value: string, label: string): string {
  const match = /^(?:([01]\d|2[0-3])):([0-5]\d)(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) {
    throw new RestaurantWorkspaceError(`${label} must be a valid 24-hour time.`, "invalid");
  }
  return `${match[1]}:${match[2]}:${match[3] ?? "00"}`;
}

function validateBusinessHourRange(input: BusinessHourInput): {
  opens_at: string;
  closes_at: string;
} {
  if (!UUID.test(input.branch_id)) {
    throw new RestaurantWorkspaceError("Invalid branch identifier.", "invalid");
  }
  if (!Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) {
    throw new RestaurantWorkspaceError("Weekday must be between 0 and 6.", "invalid");
  }
  const opensAt = normalizeClockTime(input.opens_at, "Opening time");
  const closesAt = normalizeClockTime(input.closes_at, "Closing time");
  const openSeconds = opensAt.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  const closeSeconds = closesAt.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  if (!input.closes_next_day && closeSeconds <= openSeconds) {
    throw new RestaurantWorkspaceError(
      "Closing time must be later than opening time unless it closes the next day.",
      "invalid",
    );
  }
  return { opens_at: opensAt, closes_at: closesAt };
}

function parseBusinessHour(
  value: Record<string, unknown>,
  restaurantId: string,
  branchIds: Set<string>,
): WorkspaceBusinessHour {
  const branchId = value["branch_id"];
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    typeof branchId !== "string" ||
    !branchIds.has(branchId) ||
    !Number.isInteger(value["weekday"]) ||
    (value["weekday"] as number) < 0 ||
    (value["weekday"] as number) > 6 ||
    typeof value["opens_at"] !== "string" ||
    typeof value["closes_at"] !== "string" ||
    typeof value["closes_next_day"] !== "boolean" ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError(
      "A business-hours record failed tenant validation.",
      "server",
    );
  }
  const range = validateBusinessHourRange({
    branch_id: branchId,
    weekday: value["weekday"] as number,
    opens_at: value["opens_at"],
    closes_at: value["closes_at"],
    closes_next_day: value["closes_next_day"],
  });
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    branch_id: branchId,
    weekday: value["weekday"] as number,
    opens_at: range.opens_at,
    closes_at: range.closes_at,
    closes_next_day: value["closes_next_day"],
    is_published: value["is_published"],
  };
}

function parseDeliveryZone(
  value: Record<string, unknown>,
  restaurantId: string,
  branchIds: Set<string>,
  minorUnits: number,
): WorkspaceDeliveryZone {
  const branchId = value["branch_id"];
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    typeof branchId !== "string" ||
    !branchIds.has(branchId) ||
    !isText(value["name_ar"], 160) ||
    !isText(value["name_en"], 160) ||
    typeof value["delivery_fee"] !== "string" ||
    typeof value["minimum_order"] !== "string" ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError(
      "A delivery-zone record failed tenant validation.",
      "server",
    );
  }
  let deliveryFee: string;
  let minimumOrder: string;
  try {
    deliveryFee = validatePrice(value["delivery_fee"], minorUnits);
    minimumOrder = validatePrice(value["minimum_order"], minorUnits);
  } catch {
    throw new RestaurantWorkspaceError(
      "A delivery-zone amount failed currency validation.",
      "server",
    );
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    branch_id: branchId,
    name_ar: value["name_ar"],
    name_en: value["name_en"],
    delivery_fee: deliveryFee,
    minimum_order: minimumOrder,
    is_published: value["is_published"],
  };
}

function parseCategory(value: Record<string, unknown>, restaurantId: string): WorkspaceCategory {
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    !isText(value["name_ar"], 160) ||
    !isText(value["name_en"], 160) ||
    !Number.isInteger(value["sort_order"]) ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError("A category record failed tenant validation.", "server");
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    name_ar: value["name_ar"],
    name_en: value["name_en"],
    sort_order: value["sort_order"] as number,
    is_published: value["is_published"],
  };
}

function parseMenuItem(
  value: Record<string, unknown>,
  restaurantId: string,
): Omit<WorkspaceMenuItem, "modifier_groups" | "ingredients"> {
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    typeof value["category_id"] !== "string" ||
    !UUID.test(value["category_id"]) ||
    !isText(value["name_ar"], 160) ||
    !isText(value["name_en"], 160) ||
    !isText(value["description_ar"], 2000) ||
    !isText(value["description_en"], 2000) ||
    (value["image_path"] !== null &&
      !isCatalogImagePath(value["image_path"], restaurantId, "menu-item")) ||
    typeof value["price"] !== "string" ||
    value["price"].length > 32 ||
    !DECIMAL.test(value["price"]) ||
    !Number.isInteger(value["sort_order"]) ||
    typeof value["is_available"] !== "boolean" ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError("A menu item failed tenant validation.", "server");
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    category_id: value["category_id"],
    name_ar: value["name_ar"],
    name_en: value["name_en"],
    description_ar: value["description_ar"],
    description_en: value["description_en"],
    image_path: value["image_path"] as string | null,
    price: value["price"],
    sort_order: value["sort_order"] as number,
    is_available: value["is_available"],
    is_published: value["is_published"],
  };
}

function parseModifierGroup(
  value: Record<string, unknown>,
  restaurantId: string,
): Omit<WorkspaceModifierGroup, "options"> {
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    !isText(value["name_ar"], 160) ||
    !isText(value["name_en"], 160) ||
    !Number.isInteger(value["min_selections"]) ||
    !Number.isInteger(value["max_selections"]) ||
    (value["min_selections"] as number) < 0 ||
    (value["max_selections"] as number) < 1 ||
    (value["max_selections"] as number) > 50 ||
    (value["min_selections"] as number) > (value["max_selections"] as number) ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError("A modifier group failed tenant validation.", "server");
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    name_ar: value["name_ar"],
    name_en: value["name_en"],
    min_selections: value["min_selections"] as number,
    max_selections: value["max_selections"] as number,
    is_published: value["is_published"],
  };
}

function parseModifierOption(
  value: Record<string, unknown>,
  restaurantId: string,
  groupIds: Set<string>,
): WorkspaceModifierOption {
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    typeof value["modifier_group_id"] !== "string" ||
    !groupIds.has(value["modifier_group_id"]) ||
    !isText(value["name_ar"], 160) ||
    !isText(value["name_en"], 160) ||
    !isText(value["price_delta"], 32) ||
    !DECIMAL.test(value["price_delta"]) ||
    Number(value["price_delta"]) < 0 ||
    typeof value["is_available"] !== "boolean" ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError("A modifier option failed tenant validation.", "server");
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    modifier_group_id: value["modifier_group_id"],
    name_ar: value["name_ar"],
    name_en: value["name_en"],
    price_delta: value["price_delta"],
    is_available: value["is_available"],
    is_published: value["is_published"],
  };
}

function parseMenuItemModifierGroup(
  value: Record<string, unknown>,
  restaurantId: string,
  menuItemIds: Set<string>,
  groupsById: Map<string, WorkspaceModifierGroup>,
): WorkspaceMenuItemModifierGroup {
  const menuItemId = value["menu_item_id"];
  const modifierGroupId = value["modifier_group_id"];
  const group = typeof modifierGroupId === "string" ? groupsById.get(modifierGroupId) : undefined;
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    typeof menuItemId !== "string" ||
    !menuItemIds.has(menuItemId) ||
    typeof modifierGroupId !== "string" ||
    !group ||
    !Number.isInteger(value["sort_order"]) ||
    (value["sort_order"] as number) < 0 ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError(
      "A menu-item modifier assignment failed tenant validation.",
      "server",
    );
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    menu_item_id: menuItemId,
    modifier_group_id: modifierGroupId,
    sort_order: value["sort_order"] as number,
    is_published: value["is_published"],
    group,
  };
}

function parseIngredient(
  value: Record<string, unknown>,
  restaurantId: string,
): WorkspaceIngredient {
  const allergenCode = value["allergen_code"];
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    !isText(value["name_ar"], 160) ||
    !value["name_ar"].trim() ||
    !isText(value["name_en"], 160) ||
    !value["name_en"].trim() ||
    (allergenCode !== null && !isText(allergenCode, 80)) ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError("An ingredient failed tenant validation.", "server");
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    name_ar: value["name_ar"],
    name_en: value["name_en"],
    allergen_code: allergenCode as string | null,
    is_published: value["is_published"],
  };
}

function parseMenuItemIngredient(
  value: Record<string, unknown>,
  restaurantId: string,
  menuItemIds: Set<string>,
  ingredientsById: Map<string, WorkspaceIngredient>,
): WorkspaceMenuItemIngredient {
  const menuItemId = value["menu_item_id"];
  const ingredientId = value["ingredient_id"];
  const ingredient =
    typeof ingredientId === "string" ? ingredientsById.get(ingredientId) : undefined;
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    typeof menuItemId !== "string" ||
    !menuItemIds.has(menuItemId) ||
    typeof ingredientId !== "string" ||
    !ingredient ||
    typeof value["is_removable"] !== "boolean" ||
    typeof value["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError(
      "A menu-item ingredient assignment failed tenant validation.",
      "server",
    );
  }
  return {
    id: value["id"],
    restaurant_id: restaurantId,
    menu_item_id: menuItemId,
    ingredient_id: ingredientId,
    is_removable: value["is_removable"],
    is_published: value["is_published"],
    ingredient,
  };
}

function requireMutationRow(value: unknown, label: string): Record<string, unknown> {
  const rows = requireRows(value, label);
  if (rows.length !== 1) {
    throw new RestaurantWorkspaceError(
      `The ${label} mutation did not return one record.`,
      "server",
    );
  }
  return rows[0]!;
}

function validateName(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized || normalized.length > 160) {
    throw new RestaurantWorkspaceError(`${label} must contain 1–160 characters.`, "invalid");
  }
  return normalized;
}

export function isRestaurantOnboardingEnabled(env: {
  VITE_DAWQLY_RESTAURANT_ONBOARDING_MODE?: string;
}): boolean {
  return env.VITE_DAWQLY_RESTAURANT_ONBOARDING_MODE?.trim().toLowerCase() === "live";
}

export async function fetchWorkspaceCurrencies(
  config: RestaurantWorkspaceConfig,
  options: { signal?: AbortSignal } = {},
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceCurrency[]> {
  const payload = await request(
    config,
    "currencies",
    { select: "code,minor_units", order: "code.asc", limit: "50" },
    { signal: options.signal },
    fetcher,
  );
  const rows = requireRows(payload, "currency");
  const currencies = rows.map((row) => {
    if (
      typeof row["code"] !== "string" ||
      !/^[A-Z]{3}$/.test(row["code"]) ||
      !Number.isInteger(row["minor_units"]) ||
      (row["minor_units"] as number) < 0 ||
      (row["minor_units"] as number) > 4
    ) {
      throw new RestaurantWorkspaceError("Currency metadata failed validation.", "server");
    }
    return { code: row["code"], minor_units: row["minor_units"] as number };
  });
  if (
    currencies.length === 0 ||
    new Set(currencies.map((currency) => currency.code)).size !== currencies.length
  ) {
    throw new RestaurantWorkspaceError("No valid currency options are available.", "server");
  }
  return currencies;
}

export async function createWorkspaceRestaurant(
  config: RestaurantWorkspaceConfig,
  input: CreateRestaurantInput,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const slug = input.slug.trim().toLowerCase().replace(/\s+/g, "-");
  const nameAr = validateName(input.name_ar, "Arabic restaurant name");
  const nameEn = validateName(input.name_en, "English restaurant name");
  const currencyCode = input.currency_code.trim().toUpperCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    throw new RestaurantWorkspaceError(
      "Restaurant URL must use 1–80 lowercase letters, numbers and hyphens.",
      "invalid",
    );
  }
  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    throw new RestaurantWorkspaceError("Choose a valid three-letter currency code.", "invalid");
  }
  const payload = await request(
    config,
    "rpc/create_restaurant",
    {},
    {
      method: "POST",
      body: {
        p_slug: slug,
        p_name_ar: nameAr,
        p_name_en: nameEn,
        p_currency_code: currencyCode,
      },
    },
    fetcher,
  );
  if (typeof payload !== "string" || !UUID.test(payload)) {
    throw new RestaurantWorkspaceError(
      "The server did not confirm the new restaurant identity.",
      "server",
    );
  }
  return payload;
}

function validatePrice(value: string, minorUnits: number): string {
  const normalized = value.trim();
  if (
    normalized.length === 0 ||
    normalized.length > 20 ||
    !DECIMAL.test(normalized) ||
    !Number.isInteger(minorUnits) ||
    minorUnits < 0 ||
    minorUnits > 4
  ) {
    throw new RestaurantWorkspaceError("Enter a valid non-negative price.", "invalid");
  }
  const [whole = "", fraction = ""] = normalized.split(".");
  if (whole.length > 15 || fraction.length > minorUnits) {
    throw new RestaurantWorkspaceError(
      "The price exceeds the precision allowed by this currency.",
      "invalid",
    );
  }
  return normalized;
}

export async function fetchRestaurantWorkspace(
  config: RestaurantWorkspaceConfig,
  options: { signal?: AbortSignal } = {},
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceData> {
  const membershipsPayload = await request(
    config,
    "restaurant_memberships",
    {
      select: "restaurant_id,user_id,role",
      user_id: `eq.${config.userId}`,
      order: "restaurant_id.asc",
      limit: String(WORKSPACE_LIMIT),
    },
    { signal: options.signal },
    fetcher,
  );
  const memberships = requireRows(membershipsPayload, "membership").map((row) =>
    parseMembership(row, config.userId),
  );
  const membershipByRestaurant = new Map<string, RestaurantRole>();
  for (const membership of memberships) {
    if (membershipByRestaurant.has(membership.restaurant_id)) {
      throw new RestaurantWorkspaceError("Duplicate restaurant membership returned.", "server");
    }
    membershipByRestaurant.set(membership.restaurant_id, membership.role);
  }
  const restaurantIds = [...membershipByRestaurant.keys()];
  if (restaurantIds.length === 0) return { restaurants: [] };

  const restaurantsPayload = await request(
    config,
    "restaurants",
    {
      select:
        "id,slug,name_ar,name_en,description_ar,description_en,currency_code,cover_image_path,is_published",
      id: `in.(${restaurantIds.join(",")})`,
      order: "name_ar.asc,id.asc",
      limit: String(WORKSPACE_LIMIT),
    },
    { signal: options.signal },
    fetcher,
  );
  const restaurantsRows = requireRows(restaurantsPayload, "restaurant");
  if (restaurantsRows.length !== restaurantIds.length) {
    throw new RestaurantWorkspaceError("A restaurant membership could not be resolved.", "server");
  }
  const baseRestaurants = restaurantsRows.map((row) => {
    if (typeof row["id"] !== "string") {
      throw new RestaurantWorkspaceError("A restaurant record is missing its identity.", "server");
    }
    const role = membershipByRestaurant.get(row["id"]);
    if (!role)
      throw new RestaurantWorkspaceError(
        "A restaurant does not belong to the current user.",
        "server",
      );
    return parseRestaurant(row, role);
  });
  const seenRestaurantIds = new Set(baseRestaurants.map((restaurant) => restaurant.id));
  if (seenRestaurantIds.size !== restaurantIds.length) {
    throw new RestaurantWorkspaceError(
      "The restaurant response contains a duplicate record.",
      "server",
    );
  }

  const currencyCodes = [...new Set(baseRestaurants.map((restaurant) => restaurant.currency_code))];
  const currenciesPayload = await request(
    config,
    "currencies",
    { select: "code,minor_units", code: `in.(${currencyCodes.join(",")})`, limit: "20" },
    { signal: options.signal },
    fetcher,
  );
  const currencies = requireRows(currenciesPayload, "currency");
  const minorUnits = new Map<string, number>();
  for (const currency of currencies) {
    if (
      typeof currency["code"] !== "string" ||
      !/^[A-Z]{3}$/.test(currency["code"]) ||
      !Number.isInteger(currency["minor_units"]) ||
      (currency["minor_units"] as number) < 0 ||
      (currency["minor_units"] as number) > 4
    ) {
      throw new RestaurantWorkspaceError("Currency metadata failed validation.", "server");
    }
    minorUnits.set(currency["code"], currency["minor_units"] as number);
  }

  const restaurants = await Promise.all(
    baseRestaurants.map(async (restaurant) => {
      const baseFilters = { restaurant_id: `eq.${restaurant.id}` };
      const [
        branchesPayload,
        categoriesPayload,
        menuItemsPayload,
        businessHoursPayload,
        deliveryZonesPayload,
        modifierGroupsPayload,
        modifierOptionsPayload,
        menuItemModifierGroupsPayload,
        ingredientsPayload,
        menuItemIngredientsPayload,
      ] = await Promise.all([
        request(
          config,
          "branches",
          {
            select:
              "id,restaurant_id,name_ar,name_en,public_address_ar,public_address_en,timezone,service_area,is_published,accepts_dine_in",
            ...baseFilters,
            order: "name_ar.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
        request(
          config,
          "categories",
          {
            select: "id,restaurant_id,name_ar,name_en,sort_order,is_published",
            ...baseFilters,
            order: "sort_order.asc,name_ar.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
        request(
          config,
          "menu_items",
          {
            select:
              "id,restaurant_id,category_id,name_ar,name_en,description_ar,description_en,price::text,sort_order,is_available,image_path,is_published",
            ...baseFilters,
            order: "sort_order.asc,name_ar.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
        request(
          config,
          "business_hours",
          {
            select:
              "id,restaurant_id,branch_id,weekday,opens_at,closes_at,closes_next_day,is_published",
            ...baseFilters,
            order: "branch_id.asc,weekday.asc,opens_at.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
        request(
          config,
          "delivery_zones",
          {
            select:
              "id,restaurant_id,branch_id,name_ar,name_en,delivery_fee::text,minimum_order::text,is_published",
            ...baseFilters,
            order: "branch_id.asc,name_ar.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
        request(
          config,
          "modifier_groups",
          {
            select: "id,restaurant_id,name_ar,name_en,min_selections,max_selections,is_published",
            ...baseFilters,
            order: "name_ar.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
        request(
          config,
          "modifier_options",
          {
            select:
              "id,restaurant_id,modifier_group_id,name_ar,name_en,price_delta::text,is_available,is_published",
            ...baseFilters,
            order: "name_ar.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
        request(
          config,
          "menu_item_modifier_groups",
          {
            select: "id,restaurant_id,menu_item_id,modifier_group_id,sort_order,is_published",
            ...baseFilters,
            order: "menu_item_id.asc,sort_order.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
        request(
          config,
          "ingredients",
          {
            select: "id,restaurant_id,name_ar,name_en,allergen_code,is_published",
            ...baseFilters,
            order: "name_ar.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
        request(
          config,
          "menu_item_ingredients",
          {
            select: "id,restaurant_id,menu_item_id,ingredient_id,is_removable,is_published",
            ...baseFilters,
            order: "menu_item_id.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
      ]);
      const branches = requireRows(branchesPayload, "branch").map((row) =>
        parseBranch(row, restaurant.id),
      );
      const branchIds = new Set(branches.map((branch) => branch.id));
      const categories = requireRows(categoriesPayload, "category").map((row) =>
        parseCategory(row, restaurant.id),
      );
      const menuItems = requireRows(menuItemsPayload, "menu item").map((row) =>
        parseMenuItem(row, restaurant.id),
      );
      const ingredients = requireRows(ingredientsPayload, "ingredient").map((row) =>
        parseIngredient(row, restaurant.id),
      );
      const ingredientsById = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));
      if (ingredientsById.size !== ingredients.length) {
        throw new RestaurantWorkspaceError("Duplicate ingredients were returned.", "server");
      }
      const businessHours = requireRows(businessHoursPayload, "business hours").map((row) =>
        parseBusinessHour(row, restaurant.id, branchIds),
      );
      const currencyMinorUnits = minorUnits.get(restaurant.currency_code);
      if (currencyMinorUnits === undefined) {
        throw new RestaurantWorkspaceError(
          "Restaurant currency metadata is unavailable.",
          "server",
        );
      }
      const deliveryZones = requireRows(deliveryZonesPayload, "delivery zone").map((row) =>
        parseDeliveryZone(row, restaurant.id, branchIds, currencyMinorUnits),
      );
      const modifierGroupRows = requireRows(modifierGroupsPayload, "modifier group");
      const modifierGroups = modifierGroupRows.map((row) => parseModifierGroup(row, restaurant.id));
      const modifierGroupIds = new Set(modifierGroups.map((group) => group.id));
      if (modifierGroupIds.size !== modifierGroups.length) {
        throw new RestaurantWorkspaceError("Duplicate modifier groups were returned.", "server");
      }
      const modifierOptions = requireRows(modifierOptionsPayload, "modifier option").map((row) =>
        parseModifierOption(row, restaurant.id, modifierGroupIds),
      );
      const optionsByGroup = new Map<string, WorkspaceModifierOption[]>();
      for (const option of modifierOptions) {
        const groupOptions = optionsByGroup.get(option.modifier_group_id) ?? [];
        groupOptions.push(option);
        optionsByGroup.set(option.modifier_group_id, groupOptions);
      }
      const groupsById = new Map<string, WorkspaceModifierGroup>(
        modifierGroups.map((group) => [
          group.id,
          { ...group, options: optionsByGroup.get(group.id) ?? [] },
        ]),
      );
      const menuItemIds = new Set(menuItems.map((item) => item.id));
      const modifierAssignments = requireRows(
        menuItemModifierGroupsPayload,
        "menu-item modifier assignment",
      ).map((row) => parseMenuItemModifierGroup(row, restaurant.id, menuItemIds, groupsById));
      const assignmentsByMenuItem = new Map<string, WorkspaceMenuItemModifierGroup[]>();
      for (const assignment of modifierAssignments) {
        const assignments = assignmentsByMenuItem.get(assignment.menu_item_id) ?? [];
        assignments.push(assignment);
        assignmentsByMenuItem.set(assignment.menu_item_id, assignments);
      }
      const menuItemIngredients = requireRows(
        menuItemIngredientsPayload,
        "menu-item ingredient assignment",
      ).map((row) => parseMenuItemIngredient(row, restaurant.id, menuItemIds, ingredientsById));
      const ingredientsByMenuItem = new Map<string, WorkspaceMenuItemIngredient[]>();
      for (const assignment of menuItemIngredients) {
        const assignments = ingredientsByMenuItem.get(assignment.menu_item_id) ?? [];
        assignments.push(assignment);
        ingredientsByMenuItem.set(assignment.menu_item_id, assignments);
      }
      const menuItemsWithModifiers = menuItems.map((item) => ({
        ...item,
        modifier_groups: assignmentsByMenuItem.get(item.id) ?? [],
        ingredients: ingredientsByMenuItem.get(item.id) ?? [],
      }));
      const categoryIds = new Set(categories.map((category) => category.id));
      if (menuItems.some((item) => !categoryIds.has(item.category_id))) {
        throw new RestaurantWorkspaceError(
          "A menu item refers to a category outside the restaurant.",
          "server",
        );
      }
      return {
        ...restaurant,
        currency_minor_units: currencyMinorUnits,
        branches,
        businessHours,
        deliveryZones,
        categories,
        ingredients,
        menuItems: menuItemsWithModifiers,
      };
    }),
  );

  return { restaurants };
}

function validateTimezone(value: string): string {
  const timezone = value.trim();
  if (!timezone || timezone.length > 64) {
    throw new RestaurantWorkspaceError("A valid timezone is required.", "invalid");
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    throw new RestaurantWorkspaceError("The timezone is not recognized.", "invalid");
  }
  return timezone;
}

function validateAddress(value: string | undefined, label: string): string {
  const address = (value ?? "").trim();
  if (address.length > 500) {
    throw new RestaurantWorkspaceError(`${label} must not exceed 500 characters.`, "invalid");
  }
  return address;
}

function validateBranchServiceArea(value: string | undefined): LocationId {
  if (!value || !isLocationId(value)) {
    throw new RestaurantWorkspaceError("A valid branch service area is required.", "invalid");
  }
  return value;
}

export async function createWorkspaceBranch(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  input: BranchInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceBranch> {
  if (!UUID.test(restaurantId)) {
    throw new RestaurantWorkspaceError("Invalid restaurant identifier.", "invalid");
  }
  const nameAr = validateName(input.name_ar, "Arabic branch name");
  const nameEn = validateName(input.name_en, "English branch name");
  const addressAr = validateAddress(input.public_address_ar, "Arabic branch address");
  const addressEn = validateAddress(input.public_address_en, "English branch address");
  const timezone = validateTimezone(input.timezone ?? "Asia/Gaza");
  const serviceArea = validateBranchServiceArea(input.service_area);
  const payload = await request(
    config,
    "branches",
    {
      select:
        "id,restaurant_id,name_ar,name_en,public_address_ar,public_address_en,timezone,service_area,is_published,accepts_dine_in",
    },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        name_ar: nameAr,
        name_en: nameEn,
        public_address_ar: addressAr,
        public_address_en: addressEn,
        timezone,
        service_area: serviceArea,
        is_published: input.is_published ?? false,
        accepts_dine_in: input.accepts_dine_in ?? false,
      },
    },
    fetcher,
  );
  const branch = parseBranch(requireMutationRow(payload, "branch"), restaurantId);
  if (branch.name_ar !== nameAr || branch.name_en !== nameEn) {
    throw new RestaurantWorkspaceError(
      "The created branch did not match the submitted data.",
      "server",
    );
  }
  return branch;
}

export async function updateWorkspaceBranch(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  branchId: string,
  patch: Partial<BranchInput>,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceBranch> {
  if (!UUID.test(restaurantId) || !UUID.test(branchId)) {
    throw new RestaurantWorkspaceError("Invalid branch or restaurant identifier.", "invalid");
  }
  const body: Record<string, unknown> = {};
  if (patch.name_ar !== undefined) {
    body["name_ar"] = validateName(patch.name_ar, "Arabic branch name");
  }
  if (patch.name_en !== undefined) {
    body["name_en"] = validateName(patch.name_en, "English branch name");
  }
  if (patch.public_address_ar !== undefined) {
    body["public_address_ar"] = validateAddress(patch.public_address_ar, "Arabic branch address");
  }
  if (patch.public_address_en !== undefined) {
    body["public_address_en"] = validateAddress(patch.public_address_en, "English branch address");
  }
  if (patch.timezone !== undefined) body["timezone"] = validateTimezone(patch.timezone);
  if (patch.service_area !== undefined) {
    body["service_area"] = validateBranchServiceArea(patch.service_area);
  }
  if (patch.is_published !== undefined) body["is_published"] = patch.is_published;
  if (patch.accepts_dine_in !== undefined) body["accepts_dine_in"] = patch.accepts_dine_in;
  if (Object.keys(body).length === 0) {
    throw new RestaurantWorkspaceError("No branch changes were supplied.", "invalid");
  }
  const payload = await request(
    config,
    "branches",
    {
      id: `eq.${branchId}`,
      restaurant_id: `eq.${restaurantId}`,
      select:
        "id,restaurant_id,name_ar,name_en,public_address_ar,public_address_en,timezone,service_area,is_published,accepts_dine_in",
    },
    { method: "PATCH", body },
    fetcher,
  );
  const branch = parseBranch(requireMutationRow(payload, "branch"), restaurantId);
  if (branch.id !== branchId || branch.restaurant_id !== restaurantId) {
    throw new RestaurantWorkspaceError(
      "The updated branch does not belong to this restaurant.",
      "server",
    );
  }
  return branch;
}

export async function createWorkspaceBusinessHour(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  input: BusinessHourInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceBusinessHour> {
  if (!UUID.test(restaurantId)) {
    throw new RestaurantWorkspaceError("Invalid restaurant identifier.", "invalid");
  }
  const range = validateBusinessHourRange(input);
  const payload = await request(
    config,
    "business_hours",
    {
      select: "id,restaurant_id,branch_id,weekday,opens_at,closes_at,closes_next_day,is_published",
    },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        branch_id: input.branch_id,
        weekday: input.weekday,
        ...range,
        closes_next_day: input.closes_next_day,
        is_published: input.is_published ?? false,
      },
    },
    fetcher,
  );
  const row = requireMutationRow(payload, "business hours");
  const hour = parseBusinessHour(row, restaurantId, new Set([input.branch_id]));
  if (hour.branch_id !== input.branch_id) {
    throw new RestaurantWorkspaceError("The business-hours branch does not match.", "server");
  }
  return hour;
}

export async function updateWorkspaceBusinessHour(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  hourId: string,
  input: BusinessHourInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceBusinessHour> {
  if (!UUID.test(restaurantId) || !UUID.test(hourId)) {
    throw new RestaurantWorkspaceError("Invalid business-hours identifier.", "invalid");
  }
  const range = validateBusinessHourRange(input);
  const payload = await request(
    config,
    "business_hours",
    {
      id: `eq.${hourId}`,
      restaurant_id: `eq.${restaurantId}`,
      select: "id,restaurant_id,branch_id,weekday,opens_at,closes_at,closes_next_day,is_published",
    },
    {
      method: "PATCH",
      body: {
        branch_id: input.branch_id,
        weekday: input.weekday,
        ...range,
        closes_next_day: input.closes_next_day,
        is_published: input.is_published ?? false,
      },
    },
    fetcher,
  );
  const hour = parseBusinessHour(
    requireMutationRow(payload, "business hours"),
    restaurantId,
    new Set([input.branch_id]),
  );
  if (hour.id !== hourId) {
    throw new RestaurantWorkspaceError(
      "The updated business-hours record does not match the requested identifier.",
      "server",
    );
  }
  return hour;
}

export async function deleteWorkspaceBusinessHour(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  hourId: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (!UUID.test(restaurantId) || !UUID.test(hourId)) {
    throw new RestaurantWorkspaceError("Invalid business-hours identifier.", "invalid");
  }
  await request(
    config,
    "business_hours",
    { id: `eq.${hourId}`, restaurant_id: `eq.${restaurantId}` },
    { method: "DELETE" },
    fetcher,
  );
}

export async function createWorkspaceDeliveryZone(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  minorUnits: number,
  input: DeliveryZoneInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceDeliveryZone> {
  if (!UUID.test(restaurantId) || !UUID.test(input.branch_id)) {
    throw new RestaurantWorkspaceError("Invalid restaurant or branch identifier.", "invalid");
  }
  const nameAr = validateName(input.name_ar, "Arabic delivery zone name");
  const nameEn = validateName(input.name_en, "English delivery zone name");
  const deliveryFee = validatePrice(input.delivery_fee, minorUnits);
  const minimumOrder = validatePrice(input.minimum_order, minorUnits);
  const payload = await request(
    config,
    "delivery_zones",
    {
      select:
        "id,restaurant_id,branch_id,name_ar,name_en,delivery_fee::text,minimum_order::text,is_published",
    },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        branch_id: input.branch_id,
        name_ar: nameAr,
        name_en: nameEn,
        delivery_fee: deliveryFee,
        minimum_order: minimumOrder,
        is_published: input.is_published ?? false,
      },
    },
    fetcher,
  );
  const zone = parseDeliveryZone(
    requireMutationRow(payload, "delivery zone"),
    restaurantId,
    new Set([input.branch_id]),
    minorUnits,
  );
  if (zone.delivery_fee !== deliveryFee || zone.minimum_order !== minimumOrder) {
    throw new RestaurantWorkspaceError("The delivery zone amounts did not match.", "server");
  }
  return zone;
}

export async function updateWorkspaceDeliveryZone(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  zoneId: string,
  minorUnits: number,
  input: DeliveryZoneInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceDeliveryZone> {
  if (!UUID.test(restaurantId) || !UUID.test(zoneId) || !UUID.test(input.branch_id)) {
    throw new RestaurantWorkspaceError("Invalid delivery-zone identifier.", "invalid");
  }
  const deliveryFee = validatePrice(input.delivery_fee, minorUnits);
  const minimumOrder = validatePrice(input.minimum_order, minorUnits);
  const payload = await request(
    config,
    "delivery_zones",
    {
      id: `eq.${zoneId}`,
      restaurant_id: `eq.${restaurantId}`,
      select:
        "id,restaurant_id,branch_id,name_ar,name_en,delivery_fee::text,minimum_order::text,is_published",
    },
    {
      method: "PATCH",
      body: {
        branch_id: input.branch_id,
        name_ar: validateName(input.name_ar, "Arabic delivery zone name"),
        name_en: validateName(input.name_en, "English delivery zone name"),
        delivery_fee: deliveryFee,
        minimum_order: minimumOrder,
        is_published: input.is_published ?? false,
      },
    },
    fetcher,
  );
  const zone = parseDeliveryZone(
    requireMutationRow(payload, "delivery zone"),
    restaurantId,
    new Set([input.branch_id]),
    minorUnits,
  );
  if (
    zone.id !== zoneId ||
    zone.delivery_fee !== deliveryFee ||
    zone.minimum_order !== minimumOrder
  ) {
    throw new RestaurantWorkspaceError(
      "The updated delivery zone does not match the submitted values.",
      "server",
    );
  }
  return zone;
}

export async function deleteWorkspaceDeliveryZone(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  zoneId: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (!UUID.test(restaurantId) || !UUID.test(zoneId)) {
    throw new RestaurantWorkspaceError("Invalid delivery-zone identifier.", "invalid");
  }
  await request(
    config,
    "delivery_zones",
    { id: `eq.${zoneId}`, restaurant_id: `eq.${restaurantId}` },
    { method: "DELETE" },
    fetcher,
  );
}

export async function createWorkspaceCategory(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  input: CategoryInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceCategory> {
  if (!UUID.test(restaurantId))
    throw new RestaurantWorkspaceError("Invalid restaurant identifier.", "invalid");
  const nameAr = validateName(input.name_ar, "Arabic category name");
  const nameEn = validateName(input.name_en, "English category name");
  const sortOrder = input.sort_order ?? 0;
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000) {
    throw new RestaurantWorkspaceError("Category order is invalid.", "invalid");
  }
  const payload = await request(
    config,
    "categories",
    { select: "id,restaurant_id,name_ar,name_en,sort_order,is_published" },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        name_ar: nameAr,
        name_en: nameEn,
        sort_order: sortOrder,
        is_published: input.is_published ?? false,
      },
    },
    fetcher,
  );
  const row = requireMutationRow(payload, "category");
  const category = parseCategory(row, restaurantId);
  if (category.name_ar !== nameAr || category.name_en !== nameEn) {
    throw new RestaurantWorkspaceError(
      "The created category did not match the submitted data.",
      "server",
    );
  }
  return category;
}

export async function updateWorkspaceCategory(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  categoryId: string,
  patch: Partial<Pick<CategoryInput, "name_ar" | "name_en" | "sort_order" | "is_published">>,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceCategory> {
  if (!UUID.test(restaurantId) || !UUID.test(categoryId)) {
    throw new RestaurantWorkspaceError("Invalid category or restaurant identifier.", "invalid");
  }
  const body: Record<string, unknown> = {};
  if (patch.name_ar !== undefined)
    body["name_ar"] = validateName(patch.name_ar, "Arabic category name");
  if (patch.name_en !== undefined)
    body["name_en"] = validateName(patch.name_en, "English category name");
  if (patch.sort_order !== undefined) {
    if (!Number.isInteger(patch.sort_order) || patch.sort_order < 0 || patch.sort_order > 100000) {
      throw new RestaurantWorkspaceError("Category order is invalid.", "invalid");
    }
    body["sort_order"] = patch.sort_order;
  }
  if (patch.is_published !== undefined) body["is_published"] = patch.is_published;
  if (Object.keys(body).length === 0)
    throw new RestaurantWorkspaceError("No category changes were supplied.", "invalid");
  const payload = await request(
    config,
    "categories",
    {
      id: `eq.${categoryId}`,
      restaurant_id: `eq.${restaurantId}`,
      select: "id,restaurant_id,name_ar,name_en,sort_order,is_published",
    },
    { method: "PATCH", body },
    fetcher,
  );
  return parseCategory(requireMutationRow(payload, "category"), restaurantId);
}

export async function createWorkspaceMenuItem(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  minorUnits: number,
  input: MenuItemInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceMenuItem> {
  if (!UUID.test(restaurantId) || !UUID.test(input.category_id)) {
    throw new RestaurantWorkspaceError("Invalid restaurant or category identifier.", "invalid");
  }
  const nameAr = validateName(input.name_ar, "Arabic menu item name");
  const nameEn = validateName(input.name_en, "English menu item name");
  const descriptionAr = (input.description_ar ?? "").trim();
  const descriptionEn = (input.description_en ?? "").trim();
  if (descriptionAr.length > 2000 || descriptionEn.length > 2000) {
    throw new RestaurantWorkspaceError(
      "Menu descriptions must not exceed 2,000 characters.",
      "invalid",
    );
  }
  const price = validatePrice(input.price, minorUnits);
  const sortOrder = input.sort_order ?? 0;
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000) {
    throw new RestaurantWorkspaceError("Menu item order is invalid.", "invalid");
  }
  const payload = await request(
    config,
    "menu_items",
    {
      select:
        "id,restaurant_id,category_id,name_ar,name_en,description_ar,description_en,price::text,sort_order,is_available,image_path,is_published",
    },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        category_id: input.category_id,
        name_ar: nameAr,
        name_en: nameEn,
        description_ar: descriptionAr,
        description_en: descriptionEn,
        price,
        sort_order: sortOrder,
        is_available: input.is_available ?? true,
        is_published: input.is_published ?? false,
      },
    },
    fetcher,
  );
  const item = {
    ...parseMenuItem(requireMutationRow(payload, "menu item"), restaurantId),
    modifier_groups: [],
    ingredients: [],
  };
  if (item.category_id !== input.category_id || item.price !== price) {
    throw new RestaurantWorkspaceError(
      "The created menu item did not match the submitted data.",
      "server",
    );
  }
  return item;
}

export async function updateWorkspaceMenuItem(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  itemId: string,
  patch: Partial<
    Pick<
      MenuItemInput,
      | "category_id"
      | "name_ar"
      | "name_en"
      | "description_ar"
      | "description_en"
      | "price"
      | "sort_order"
      | "is_available"
      | "is_published"
    >
  > & { image_path?: string | null },
  minorUnits: number,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceMenuItem> {
  if (!UUID.test(restaurantId) || !UUID.test(itemId)) {
    throw new RestaurantWorkspaceError("Invalid menu item or restaurant identifier.", "invalid");
  }
  const body: Record<string, unknown> = {};
  if (patch.category_id !== undefined) {
    if (!UUID.test(patch.category_id))
      throw new RestaurantWorkspaceError("Invalid category identifier.", "invalid");
    body["category_id"] = patch.category_id;
  }
  if (patch.name_ar !== undefined)
    body["name_ar"] = validateName(patch.name_ar, "Arabic menu item name");
  if (patch.name_en !== undefined)
    body["name_en"] = validateName(patch.name_en, "English menu item name");
  if (patch.description_ar !== undefined) {
    const description = patch.description_ar.trim();
    if (description.length > 2000)
      throw new RestaurantWorkspaceError("Arabic description is too long.", "invalid");
    body["description_ar"] = description;
  }
  if (patch.description_en !== undefined) {
    const description = patch.description_en.trim();
    if (description.length > 2000)
      throw new RestaurantWorkspaceError("English description is too long.", "invalid");
    body["description_en"] = description;
  }
  if (patch.price !== undefined) body["price"] = validatePrice(patch.price, minorUnits);
  if (patch.sort_order !== undefined) {
    if (!Number.isInteger(patch.sort_order) || patch.sort_order < 0 || patch.sort_order > 100000) {
      throw new RestaurantWorkspaceError("Menu item order is invalid.", "invalid");
    }
    body["sort_order"] = patch.sort_order;
  }
  if (patch.is_available !== undefined) body["is_available"] = patch.is_available;
  if (patch.is_published !== undefined) body["is_published"] = patch.is_published;
  if (patch.image_path !== undefined) {
    if (
      patch.image_path !== null &&
      !isCatalogImagePath(patch.image_path, restaurantId, "menu-item")
    ) {
      throw new RestaurantWorkspaceError(
        "The menu image path does not belong to this restaurant.",
        "invalid",
      );
    }
    body["image_path"] = patch.image_path;
  }
  if (Object.keys(body).length === 0)
    throw new RestaurantWorkspaceError("No menu item changes were supplied.", "invalid");
  const payload = await request(
    config,
    "menu_items",
    {
      id: `eq.${itemId}`,
      restaurant_id: `eq.${restaurantId}`,
      select:
        "id,restaurant_id,category_id,name_ar,name_en,description_ar,description_en,price::text,sort_order,is_available,image_path,is_published",
    },
    { method: "PATCH", body },
    fetcher,
  );
  const item = {
    ...parseMenuItem(requireMutationRow(payload, "menu item"), restaurantId),
    modifier_groups: [],
    ingredients: [],
  };
  if (item.id !== itemId || item.restaurant_id !== restaurantId) {
    throw new RestaurantWorkspaceError(
      "The updated menu item does not belong to this restaurant.",
      "server",
    );
  }
  return item;
}

export async function createWorkspaceModifierGroup(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  input: ModifierGroupInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceModifierGroup> {
  if (!UUID.test(restaurantId)) {
    throw new RestaurantWorkspaceError("Invalid restaurant identifier.", "invalid");
  }
  const min = input.min_selections;
  const max = input.max_selections;
  if (
    !Number.isInteger(min) ||
    !Number.isInteger(max) ||
    min < 0 ||
    max < 1 ||
    max > 50 ||
    min > max
  ) {
    throw new RestaurantWorkspaceError("Modifier selection limits are invalid.", "invalid");
  }
  const payload = await request(
    config,
    "modifier_groups",
    {
      select: "id,restaurant_id,name_ar,name_en,min_selections,max_selections,is_published",
    },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        name_ar: validateName(input.name_ar, "Arabic modifier group name"),
        name_en: validateName(input.name_en, "English modifier group name"),
        min_selections: min,
        max_selections: max,
        is_published: input.is_published ?? false,
      },
    },
    fetcher,
  );
  return {
    ...parseModifierGroup(requireMutationRow(payload, "modifier group"), restaurantId),
    options: [],
  };
}

export async function updateWorkspaceModifierGroup(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  groupId: string,
  patch: Partial<ModifierGroupInput>,
  fetcher: typeof fetch = fetch,
): Promise<Omit<WorkspaceModifierGroup, "options">> {
  if (!UUID.test(restaurantId) || !UUID.test(groupId)) {
    throw new RestaurantWorkspaceError("Invalid modifier group identifier.", "invalid");
  }
  const body: Record<string, unknown> = {};
  if (patch.name_ar !== undefined) {
    body["name_ar"] = validateName(patch.name_ar, "Arabic modifier group name");
  }
  if (patch.name_en !== undefined) {
    body["name_en"] = validateName(patch.name_en, "English modifier group name");
  }
  if (patch.min_selections !== undefined || patch.max_selections !== undefined) {
    if (
      patch.min_selections === undefined ||
      patch.max_selections === undefined ||
      !Number.isInteger(patch.min_selections) ||
      !Number.isInteger(patch.max_selections) ||
      patch.min_selections < 0 ||
      patch.max_selections < 1 ||
      patch.max_selections > 50 ||
      patch.min_selections > patch.max_selections
    ) {
      throw new RestaurantWorkspaceError(
        "Update both modifier selection limits with a valid range.",
        "invalid",
      );
    }
    body["min_selections"] = patch.min_selections;
    body["max_selections"] = patch.max_selections;
  }
  if (patch.is_published !== undefined) body["is_published"] = patch.is_published;
  if (Object.keys(body).length === 0) {
    throw new RestaurantWorkspaceError("No modifier group changes were supplied.", "invalid");
  }
  const payload = await request(
    config,
    "modifier_groups",
    {
      id: `eq.${groupId}`,
      restaurant_id: `eq.${restaurantId}`,
      select: "id,restaurant_id,name_ar,name_en,min_selections,max_selections,is_published",
    },
    { method: "PATCH", body },
    fetcher,
  );
  const group = parseModifierGroup(requireMutationRow(payload, "modifier group"), restaurantId);
  if (group.id !== groupId) {
    throw new RestaurantWorkspaceError("The modifier group response did not match.", "server");
  }
  return group;
}

export async function createWorkspaceModifierOption(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  groupId: string,
  minorUnits: number,
  input: ModifierOptionInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceModifierOption> {
  if (!UUID.test(restaurantId) || !UUID.test(groupId)) {
    throw new RestaurantWorkspaceError("Invalid modifier group identifier.", "invalid");
  }
  const priceDelta = validatePrice(input.price_delta, minorUnits);
  const payload = await request(
    config,
    "modifier_options",
    {
      select:
        "id,restaurant_id,modifier_group_id,name_ar,name_en,price_delta::text,is_available,is_published",
    },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        modifier_group_id: groupId,
        name_ar: validateName(input.name_ar, "Arabic modifier option name"),
        name_en: validateName(input.name_en, "English modifier option name"),
        price_delta: priceDelta,
        is_available: input.is_available ?? true,
        is_published: input.is_published ?? false,
      },
    },
    fetcher,
  );
  const option = parseModifierOption(
    requireMutationRow(payload, "modifier option"),
    restaurantId,
    new Set([groupId]),
  );
  if (option.price_delta !== priceDelta) {
    throw new RestaurantWorkspaceError("The modifier option price did not match.", "server");
  }
  return option;
}

export async function updateWorkspaceModifierOption(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  groupId: string,
  optionId: string,
  minorUnits: number,
  patch: Partial<ModifierOptionInput>,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceModifierOption> {
  if (!UUID.test(restaurantId) || !UUID.test(groupId) || !UUID.test(optionId)) {
    throw new RestaurantWorkspaceError("Invalid modifier option identifier.", "invalid");
  }
  const body: Record<string, unknown> = {};
  if (patch.name_ar !== undefined) {
    body["name_ar"] = validateName(patch.name_ar, "Arabic modifier option name");
  }
  if (patch.name_en !== undefined) {
    body["name_en"] = validateName(patch.name_en, "English modifier option name");
  }
  if (patch.price_delta !== undefined) {
    body["price_delta"] = validatePrice(patch.price_delta, minorUnits);
  }
  if (patch.is_available !== undefined) body["is_available"] = patch.is_available;
  if (patch.is_published !== undefined) body["is_published"] = patch.is_published;
  if (Object.keys(body).length === 0) {
    throw new RestaurantWorkspaceError("No modifier option changes were supplied.", "invalid");
  }
  const payload = await request(
    config,
    "modifier_options",
    {
      id: `eq.${optionId}`,
      restaurant_id: `eq.${restaurantId}`,
      modifier_group_id: `eq.${groupId}`,
      select:
        "id,restaurant_id,modifier_group_id,name_ar,name_en,price_delta::text,is_available,is_published",
    },
    { method: "PATCH", body },
    fetcher,
  );
  const option = parseModifierOption(
    requireMutationRow(payload, "modifier option"),
    restaurantId,
    new Set([groupId]),
  );
  if (option.id !== optionId) {
    throw new RestaurantWorkspaceError("The updated modifier option did not match.", "server");
  }
  return option;
}

export async function createWorkspaceMenuItemModifierGroup(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  menuItemId: string,
  group: WorkspaceModifierGroup,
  sortOrder: number,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceMenuItemModifierGroup> {
  if (
    !UUID.test(restaurantId) ||
    !UUID.test(menuItemId) ||
    group.restaurant_id !== restaurantId ||
    !UUID.test(group.id) ||
    !Number.isInteger(sortOrder) ||
    sortOrder < 0 ||
    sortOrder > 100000
  ) {
    throw new RestaurantWorkspaceError("Invalid menu-item modifier assignment.", "invalid");
  }
  const payload = await request(
    config,
    "menu_item_modifier_groups",
    {
      select: "id,restaurant_id,menu_item_id,modifier_group_id,sort_order,is_published",
    },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        menu_item_id: menuItemId,
        modifier_group_id: group.id,
        sort_order: sortOrder,
        is_published: false,
      },
    },
    fetcher,
  );
  const row = requireMutationRow(payload, "menu-item modifier assignment");
  if (
    typeof row["id"] !== "string" ||
    !UUID.test(row["id"]) ||
    row["restaurant_id"] !== restaurantId ||
    row["menu_item_id"] !== menuItemId ||
    row["modifier_group_id"] !== group.id ||
    row["sort_order"] !== sortOrder ||
    typeof row["is_published"] !== "boolean"
  ) {
    throw new RestaurantWorkspaceError(
      "The menu-item modifier assignment response did not match.",
      "server",
    );
  }
  return {
    id: row["id"],
    restaurant_id: restaurantId,
    menu_item_id: menuItemId,
    modifier_group_id: group.id,
    sort_order: sortOrder,
    is_published: row["is_published"],
    group,
  };
}

export async function updateWorkspaceMenuItemModifierGroup(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  assignment: WorkspaceMenuItemModifierGroup,
  isPublished: boolean,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceMenuItemModifierGroup> {
  if (
    !UUID.test(restaurantId) ||
    assignment.restaurant_id !== restaurantId ||
    !UUID.test(assignment.id) ||
    !UUID.test(assignment.menu_item_id) ||
    assignment.group.restaurant_id !== restaurantId
  ) {
    throw new RestaurantWorkspaceError("Invalid menu-item modifier assignment.", "invalid");
  }
  const payload = await request(
    config,
    "menu_item_modifier_groups",
    {
      id: `eq.${assignment.id}`,
      restaurant_id: `eq.${restaurantId}`,
      menu_item_id: `eq.${assignment.menu_item_id}`,
      select: "id,restaurant_id,menu_item_id,modifier_group_id,sort_order,is_published",
    },
    { method: "PATCH", body: { is_published: isPublished } },
    fetcher,
  );
  const row = requireMutationRow(payload, "menu-item modifier assignment");
  if (
    row["id"] !== assignment.id ||
    row["restaurant_id"] !== restaurantId ||
    row["menu_item_id"] !== assignment.menu_item_id ||
    row["modifier_group_id"] !== assignment.modifier_group_id ||
    row["is_published"] !== isPublished
  ) {
    throw new RestaurantWorkspaceError(
      "The updated menu-item modifier assignment did not match.",
      "server",
    );
  }
  return { ...assignment, is_published: isPublished };
}

export async function deleteWorkspaceModifierGroup(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  groupId: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (!UUID.test(restaurantId) || !UUID.test(groupId)) {
    throw new RestaurantWorkspaceError("Invalid modifier group identifier.", "invalid");
  }
  await request(
    config,
    "modifier_groups",
    { id: `eq.${groupId}`, restaurant_id: `eq.${restaurantId}` },
    { method: "DELETE" },
    fetcher,
  );
}

// Ingredient catalog and per-menu-item ingredient assignments --------------------

function validateAllergenCode(value: string | null | undefined): string | null {
  const normalized = (value ?? "").trim();
  if (normalized.length > 80) {
    throw new RestaurantWorkspaceError("Allergen code must not exceed 80 characters.", "invalid");
  }
  return normalized || null;
}

export async function createWorkspaceIngredient(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  input: IngredientInput,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceIngredient> {
  if (!UUID.test(restaurantId)) {
    throw new RestaurantWorkspaceError("Invalid restaurant identifier.", "invalid");
  }
  const nameAr = validateName(input.name_ar, "Arabic ingredient name");
  const nameEn = validateName(input.name_en, "English ingredient name");
  const allergenCode = validateAllergenCode(input.allergen_code);
  const payload = await request(
    config,
    "ingredients",
    {
      select: "id,restaurant_id,name_ar,name_en,allergen_code,is_published",
    },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        name_ar: nameAr,
        name_en: nameEn,
        allergen_code: allergenCode,
        is_published: input.is_published ?? true,
      },
    },
    fetcher,
  );
  const ingredient = parseIngredient(requireMutationRow(payload, "ingredient"), restaurantId);
  if (
    ingredient.name_ar !== nameAr ||
    ingredient.name_en !== nameEn ||
    ingredient.allergen_code !== allergenCode
  ) {
    throw new RestaurantWorkspaceError(
      "The created ingredient did not match the submitted data.",
      "server",
    );
  }
  return ingredient;
}

export async function updateWorkspaceIngredient(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  ingredientId: string,
  patch: Partial<IngredientInput>,
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceIngredient> {
  if (!UUID.test(restaurantId) || !UUID.test(ingredientId)) {
    throw new RestaurantWorkspaceError("Invalid ingredient identifier.", "invalid");
  }
  const body: Record<string, unknown> = {};
  if (patch.name_ar !== undefined) {
    body["name_ar"] = validateName(patch.name_ar, "Arabic ingredient name");
  }
  if (patch.name_en !== undefined) {
    body["name_en"] = validateName(patch.name_en, "English ingredient name");
  }
  if (patch.allergen_code !== undefined) {
    body["allergen_code"] = validateAllergenCode(patch.allergen_code);
  }
  if (patch.is_published !== undefined) body["is_published"] = patch.is_published;
  if (Object.keys(body).length === 0) {
    throw new RestaurantWorkspaceError("No ingredient changes were supplied.", "invalid");
  }
  const payload = await request(
    config,
    "ingredients",
    {
      id: `eq.${ingredientId}`,
      restaurant_id: `eq.${restaurantId}`,
      select: "id,restaurant_id,name_ar,name_en,allergen_code,is_published",
    },
    { method: "PATCH", body },
    fetcher,
  );
  const ingredient = parseIngredient(requireMutationRow(payload, "ingredient"), restaurantId);
  if (ingredient.id !== ingredientId) {
    throw new RestaurantWorkspaceError("The updated ingredient did not match.", "server");
  }
  return ingredient;
}

export async function createWorkspaceMenuItemIngredient(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  menuItemId: string,
  ingredient: WorkspaceIngredient,
  input: { is_removable?: boolean; is_published?: boolean } = {},
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceMenuItemIngredient> {
  if (
    !UUID.test(restaurantId) ||
    !UUID.test(menuItemId) ||
    ingredient.restaurant_id !== restaurantId ||
    !UUID.test(ingredient.id)
  ) {
    throw new RestaurantWorkspaceError("Invalid menu-item ingredient assignment.", "invalid");
  }
  const payload = await request(
    config,
    "menu_item_ingredients",
    {
      select: "id,restaurant_id,menu_item_id,ingredient_id,is_removable,is_published",
    },
    {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        menu_item_id: menuItemId,
        ingredient_id: ingredient.id,
        is_removable: input.is_removable ?? true,
        is_published: input.is_published ?? false,
      },
    },
    fetcher,
  );
  return parseMenuItemIngredient(
    requireMutationRow(payload, "menu-item ingredient assignment"),
    restaurantId,
    new Set([menuItemId]),
    new Map([[ingredient.id, ingredient]]),
  );
}

export async function updateWorkspaceMenuItemIngredient(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  assignment: WorkspaceMenuItemIngredient,
  patch: { is_removable?: boolean; is_published?: boolean },
  fetcher: typeof fetch = fetch,
): Promise<WorkspaceMenuItemIngredient> {
  if (
    !UUID.test(restaurantId) ||
    assignment.restaurant_id !== restaurantId ||
    !UUID.test(assignment.id) ||
    !UUID.test(assignment.menu_item_id) ||
    assignment.ingredient.restaurant_id !== restaurantId ||
    assignment.ingredient_id !== assignment.ingredient.id
  ) {
    throw new RestaurantWorkspaceError("Invalid menu-item ingredient assignment.", "invalid");
  }
  const body: Record<string, unknown> = {};
  if (patch.is_removable !== undefined) body["is_removable"] = patch.is_removable;
  if (patch.is_published !== undefined) body["is_published"] = patch.is_published;
  if (Object.keys(body).length === 0) {
    throw new RestaurantWorkspaceError("No menu-item ingredient changes were supplied.", "invalid");
  }
  const payload = await request(
    config,
    "menu_item_ingredients",
    {
      id: `eq.${assignment.id}`,
      restaurant_id: `eq.${restaurantId}`,
      menu_item_id: `eq.${assignment.menu_item_id}`,
      ingredient_id: `eq.${assignment.ingredient_id}`,
      select: "id,restaurant_id,menu_item_id,ingredient_id,is_removable,is_published",
    },
    { method: "PATCH", body },
    fetcher,
  );
  const updated = parseMenuItemIngredient(
    requireMutationRow(payload, "menu-item ingredient assignment"),
    restaurantId,
    new Set([assignment.menu_item_id]),
    new Map([[assignment.ingredient.id, assignment.ingredient]]),
  );
  if (
    updated.id !== assignment.id ||
    updated.is_removable !== (patch.is_removable ?? assignment.is_removable) ||
    updated.is_published !== (patch.is_published ?? assignment.is_published)
  ) {
    throw new RestaurantWorkspaceError(
      "The updated menu-item ingredient assignment did not match.",
      "server",
    );
  }
  return updated;
}

export async function deleteWorkspaceMenuItemIngredient(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  assignment: WorkspaceMenuItemIngredient,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (
    !UUID.test(restaurantId) ||
    assignment.restaurant_id !== restaurantId ||
    !UUID.test(assignment.id) ||
    !UUID.test(assignment.menu_item_id) ||
    assignment.ingredient.restaurant_id !== restaurantId
  ) {
    throw new RestaurantWorkspaceError("Invalid menu-item ingredient assignment.", "invalid");
  }
  await request(
    config,
    "menu_item_ingredients",
    {
      id: `eq.${assignment.id}`,
      restaurant_id: `eq.${restaurantId}`,
      menu_item_id: `eq.${assignment.menu_item_id}`,
      ingredient_id: `eq.${assignment.ingredient_id}`,
    },
    { method: "DELETE" },
    fetcher,
  );
}

/** Update a restaurant's cover reference; RLS limits this operation to owners/managers. */
export async function updateWorkspaceRestaurantCoverImage(
  config: RestaurantWorkspaceConfig,
  restaurantId: string,
  imagePath: string | null,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  if (!UUID.test(restaurantId)) {
    throw new RestaurantWorkspaceError("Invalid restaurant identifier.", "invalid");
  }
  if (imagePath !== null && !isCatalogImagePath(imagePath, restaurantId, "restaurant-cover")) {
    throw new RestaurantWorkspaceError(
      "The cover image path does not belong to this restaurant.",
      "invalid",
    );
  }
  const payload = await request(
    config,
    "restaurants",
    {
      id: `eq.${restaurantId}`,
      select: "id,cover_image_path",
    },
    { method: "PATCH", body: { cover_image_path: imagePath } },
    fetcher,
  );
  const row = requireMutationRow(payload, "restaurant cover");
  if (row["id"] !== restaurantId || row["cover_image_path"] !== imagePath) {
    throw new RestaurantWorkspaceError(
      "The updated restaurant cover does not match the requested tenant and path.",
      "server",
    );
  }
  return imagePath;
}
