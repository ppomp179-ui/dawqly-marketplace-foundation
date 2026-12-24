import { isCatalogImagePath } from "@/lib/catalog-image-storage";
import { isLocationId, type LocationId } from "@/lib/i18n";

/**
 * Minimal, dependency-free Supabase PostgREST reader for public catalog data.
 *
 * This module is intentionally read-only and safe for browser use:
 * - only Supabase project URL + publishable/anon key are accepted;
 * - no service-role secret is allowed here;
 * - public RLS policies remain the authorization boundary.
 *
 * Live-mode pages call this adapter with explicit loading, error and empty states.
 * The adapter remains read-only; no cart or order mutation is performed here.
 */

export type PublicRestaurantRecord = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  currency_code: string;
  cover_image_path: string | null;
  is_published: true;
};

type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
};

const PUBLIC_KEY_ENV = "VITE_SUPABASE_PUBLISHABLE_KEY";
const PUBLIC_URL_ENV = "VITE_SUPABASE_URL";

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
  return globalThis.atob(padded);
}

function isPrivilegedKey(key: string): boolean {
  const trimmed = key.trim();
  // Supabase's newer secret keys are not JWTs, so reject their prefix explicitly.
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

function readConfig(): SupabasePublicConfig | null {
  const rawUrl = import.meta.env[PUBLIC_URL_ENV]?.trim();
  const publishableKey = import.meta.env[PUBLIC_KEY_ENV]?.trim();

  if (!rawUrl || !publishableKey) return null;
  if (isPrivilegedKey(publishableKey)) return null;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return null;
  }
  const isLocalDevelopmentHost = ["localhost", "127.0.0.1", "[::1]"].includes(parsedUrl.hostname);
  if (
    parsedUrl.protocol !== "https:" &&
    !(parsedUrl.protocol === "http:" && isLocalDevelopmentHost)
  ) {
    return null;
  }

  return {
    url: rawUrl.replace(/\/+$/, ""),
    publishableKey,
  };
}

export class PublicCatalogError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "PublicCatalogError";
  }
}

export function isPublicCatalogConfigured(): boolean {
  return readConfig() !== null;
}

/**
 * Fetch a bounded page of published restaurants.
 * Uses exact column selection, stable ordering, and server-side pagination.
 */
export async function fetchPublishedRestaurants(
  options?: PublicCatalogPageOptions,
): Promise<PublicRestaurantRecord[]> {
  const serviceArea = options?.serviceArea;
  if (serviceArea !== undefined && !isLocationId(serviceArea)) {
    throw new PublicCatalogError(
      "A valid service area is required to read the restaurant directory.",
    );
  }
  const filters: Record<string, string> = { is_published: "eq.true" };
  const select =
    serviceArea === undefined
      ? "id,slug,name_ar,name_en,description_ar,description_en,currency_code,cover_image_path,is_published"
      : "id,slug,name_ar,name_en,description_ar,description_en,currency_code,cover_image_path,is_published,branches!inner(service_area)";
  if (serviceArea !== undefined) {
    filters["branches.is_published"] = "eq.true";
    filters["branches.service_area"] = "eq." + serviceArea;
  }
  return fetchPublicRows(
    "restaurants",
    select,
    filters,
    "name_ar.asc,id.asc",
    options,
    isPublicRestaurantRecord,
    { defaultPageSize: 20, maxPageSize: 50 },
  );
}

/** Fetch one published restaurant by a validated public URL slug. */
export async function fetchPublishedRestaurantBySlug(
  slug: string,
  options?: Pick<PublicCatalogPageOptions, "signal" | "serviceArea">,
): Promise<PublicRestaurantRecord | null> {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)) {
    throw new PublicCatalogError("A valid restaurant slug is required.");
  }
  const serviceArea = options?.serviceArea;
  if (serviceArea !== undefined && !isLocationId(serviceArea)) {
    throw new PublicCatalogError("A valid service area is required to read the restaurant.");
  }
  const filters: Record<string, string> = {
    slug: "eq." + normalizedSlug,
    is_published: "eq.true",
  };
  const select =
    serviceArea === undefined
      ? "id,slug,name_ar,name_en,description_ar,description_en,currency_code,cover_image_path,is_published"
      : "id,slug,name_ar,name_en,description_ar,description_en,currency_code,cover_image_path,is_published,branches!inner(service_area)";
  if (serviceArea !== undefined) {
    filters["branches.is_published"] = "eq.true";
    filters["branches.service_area"] = "eq." + serviceArea;
  }
  const rows = await fetchPublicRows(
    "restaurants",
    select,
    filters,
    "name_ar.asc",
    {
      page: 0,
      pageSize: 1,
      ...(options?.signal ? { signal: options.signal } : {}),
    },
    isPublicRestaurantRecord,
    { defaultPageSize: 1, maxPageSize: 1 },
  );
  return rows[0] ?? null;
}

function isPublicRestaurantRecord(value: unknown): value is PublicRestaurantRecord {
  if (value === null || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record["id"] === "string" &&
    typeof record["slug"] === "string" &&
    typeof record["name_ar"] === "string" &&
    typeof record["name_en"] === "string" &&
    typeof record["description_ar"] === "string" &&
    typeof record["description_en"] === "string" &&
    typeof record["currency_code"] === "string" &&
    (record["cover_image_path"] === null ||
      isCatalogImagePath(record["cover_image_path"], String(record["id"]), "restaurant-cover")) &&
    record["is_published"] === true
  );
}

export type PublicCatalogPageOptions = {
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
  /** Filter restaurant discovery and branch details to a normalized Gaza service area. */
  serviceArea?: LocationId;
  /** Restrict a restaurant catalogue read to the selected cart item IDs. */
  menuItemIds?: readonly string[];
};

export type PublicBranchRecord = {
  id: string;
  restaurant_id: string;
  name_ar: string;
  name_en: string;
  public_address_ar: string;
  public_address_en: string;
  timezone: string;
  service_area: LocationId | null;
  is_published: true;
  accepts_dine_in: boolean;
};

export type PublicBusinessHourRecord = {
  id: string;
  restaurant_id: string;
  branch_id: string;
  weekday: number;
  opens_at: string;
  closes_at: string;
  closes_next_day: boolean;
  is_published: true;
};

export type PublicDeliveryZoneRecord = {
  id: string;
  restaurant_id: string;
  branch_id: string;
  name_ar: string;
  name_en: string;
  delivery_fee: DecimalValue;
  minimum_order: DecimalValue;
  is_published: true;
};

export type PublicCategoryRecord = {
  id: string;
  restaurant_id: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
  is_published: true;
};

type DecimalValue = string;

export type PublicCurrencyRecord = {
  code: string;
  minor_units: number;
};

type PublicMenuItemRow = {
  id: string;
  restaurant_id: string;
  category_id: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  price: DecimalValue;
  is_available: boolean;
  sort_order: number;
  image_path: string | null;
  is_published: true;
};

type PublicMenuItemModifierGroupRow = {
  id: string;
  restaurant_id: string;
  menu_item_id: string;
  modifier_group_id: string;
  sort_order: number;
  is_published: true;
};

type PublicModifierGroupRow = {
  id: string;
  restaurant_id: string;
  name_ar: string;
  name_en: string;
  min_selections: number;
  max_selections: number;
  is_published: true;
};

type PublicModifierOptionRow = {
  id: string;
  restaurant_id: string;
  modifier_group_id: string;
  name_ar: string;
  name_en: string;
  price_delta: DecimalValue;
  is_available: boolean;
  is_published: true;
};

export type PublicModifierOption = PublicModifierOptionRow;

export type PublicIngredient = {
  id: string;
  restaurant_id: string;
  name_ar: string;
  name_en: string;
  allergen_code: string | null;
  is_published: true;
};

type PublicMenuItemIngredientRow = {
  id: string;
  restaurant_id: string;
  menu_item_id: string;
  ingredient_id: string;
  is_removable: boolean;
  is_published: true;
};

export type PublicMenuItemIngredient = {
  id: string;
  is_removable: boolean;
  ingredient: PublicIngredient;
};

export type PublicModifierGroup = PublicModifierGroupRow & {
  options: PublicModifierOption[];
};

export type PublicMenuItemModifierGroup = {
  id: string;
  sort_order: number;
  group: PublicModifierGroup;
};

export type PublicMenuItem = Omit<PublicMenuItemRow, "price"> & {
  price: string;
  modifier_groups: PublicMenuItemModifierGroup[];
  ingredients: PublicMenuItemIngredient[];
};

export type PublicRestaurantCatalog = {
  currency: PublicCurrencyRecord;
  branches: PublicBranchRecord[];
  businessHours: PublicBusinessHourRecord[];
  deliveryZones: PublicDeliveryZoneRecord[];
  categories: PublicCategoryRecord[];
  menuItems: PublicMenuItem[];
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_CART_MENU_ITEM_IDS = 50;
const DEFAULT_CATALOG_PAGE_SIZE = 100;

function normalizeCartMenuItemIds(value: readonly string[]): string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > MAX_CART_MENU_ITEM_IDS ||
    value.some((id) => typeof id !== "string" || !UUID_PATTERN.test(id))
  ) {
    throw new PublicCatalogError("A valid list of up to 50 cart menu item IDs is required.");
  }
  return [...new Set(value)];
}

function inFilter(ids: readonly string[]): string {
  return `in.(${ids.join(",")})`;
}
const MAX_CATALOG_PAGE_SIZE = 200;

function normalizePage(
  options: PublicCatalogPageOptions | undefined,
  defaultPageSize: number,
  maxPageSize: number,
) {
  const requestedPage = options?.page ?? 0;
  const requestedPageSize = options?.pageSize ?? defaultPageSize;
  const page = Number.isFinite(requestedPage)
    ? Math.min(1_000_000, Math.max(0, Math.floor(requestedPage)))
    : 0;
  const pageSize = Number.isFinite(requestedPageSize)
    ? Math.min(maxPageSize, Math.max(1, Math.floor(requestedPageSize)))
    : defaultPageSize;
  const from = page * pageSize;
  return { pageSize, from, to: from + pageSize - 1 };
}

async function fetchPublicRows<T>(
  table: string,
  select: string,
  filters: Record<string, string>,
  order: string,
  options: PublicCatalogPageOptions | undefined,
  isRecord: (value: unknown) => value is T,
  pageDefaults = { defaultPageSize: DEFAULT_CATALOG_PAGE_SIZE, maxPageSize: MAX_CATALOG_PAGE_SIZE },
): Promise<T[]> {
  const config = readConfig();
  if (!config) {
    throw new PublicCatalogError(
      "Public catalog is not configured. Set the Supabase URL and publishable key.",
    );
  }

  const { pageSize, from, to } = normalizePage(
    options,
    pageDefaults.defaultPageSize,
    pageDefaults.maxPageSize,
  );
  const endpoint = new URL(`/rest/v1/${table}`, config.url);
  endpoint.searchParams.set("select", select);
  for (const [key, value] of Object.entries(filters)) {
    endpoint.searchParams.set(key, value);
  }
  endpoint.searchParams.set("order", order);
  endpoint.searchParams.set("limit", String(pageSize));

  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      apikey: config.publishableKey,
      Authorization: `Bearer ${config.publishableKey}`,
      Accept: "application/json",
      Range: `${from}-${to}`,
    },
    signal: options?.signal ?? null,
  });

  if (!response.ok) {
    throw new PublicCatalogError(
      `Supabase public catalog request failed (HTTP ${response.status}).`,
      response.status,
    );
  }

  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) {
    throw new PublicCatalogError("Supabase returned an unexpected catalog response.");
  }
  return payload.filter(isRecord);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

/**
 * Keep PostgreSQL NUMERIC values as decimal strings. The PostgREST SELECT casts
 * ensure JSON parsing never converts money into an imprecise JavaScript number.
 */
function parseNonNegativeDecimal(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (normalized.length === 0 || normalized.length > 128 || !/^\d+(?:\.\d+)?$/.test(normalized)) {
    return null;
  }
  return normalized;
}

function isPublicCurrencyRecord(value: unknown): value is PublicCurrencyRecord {
  if (!isRecord(value)) return false;
  return (
    typeof value["code"] === "string" &&
    /^[A-Z]{3}$/.test(value["code"]) &&
    isInteger(value["minor_units"]) &&
    value["minor_units"] >= 0 &&
    value["minor_units"] <= 4
  );
}

function isPublicBranchRecord(value: unknown): value is PublicBranchRecord {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value["id"]) &&
    isNonEmptyString(value["restaurant_id"]) &&
    isNonEmptyString(value["name_ar"]) &&
    isNonEmptyString(value["name_en"]) &&
    typeof value["public_address_ar"] === "string" &&
    typeof value["public_address_en"] === "string" &&
    isNonEmptyString(value["timezone"]) &&
    (value["service_area"] === undefined ||
      value["service_area"] === null ||
      (typeof value["service_area"] === "string" && isLocationId(value["service_area"]))) &&
    typeof value["accepts_dine_in"] === "boolean" &&
    value["is_published"] === true
  );
}

function isPublicBusinessHourRecord(value: unknown): value is PublicBusinessHourRecord {
  if (!isRecord(value)) return false;
  const validTime = (time: unknown): time is string =>
    typeof time === "string" && /^(?:([01]\d|2[0-3])):[0-5]\d(?::[0-5]\d)?$/.test(time);
  const opensAt = value["opens_at"];
  const closesAt = value["closes_at"];
  const closesNextDay = value["closes_next_day"];
  if (
    !isNonEmptyString(value["id"]) ||
    !UUID_PATTERN.test(value["id"]) ||
    !isNonEmptyString(value["restaurant_id"]) ||
    !UUID_PATTERN.test(value["restaurant_id"]) ||
    !isNonEmptyString(value["branch_id"]) ||
    !UUID_PATTERN.test(value["branch_id"]) ||
    !isInteger(value["weekday"]) ||
    value["weekday"] < 0 ||
    value["weekday"] > 6 ||
    !validTime(opensAt) ||
    !validTime(closesAt) ||
    typeof closesNextDay !== "boolean" ||
    value["is_published"] !== true
  ) {
    return false;
  }
  const toMinutes = (time: string) => {
    const [hours = "0", minutes = "0"] = time.split(":");
    return Number(hours) * 60 + Number(minutes);
  };
  return closesNextDay || toMinutes(closesAt) > toMinutes(opensAt);
}

function isPublicDeliveryZoneRecord(value: unknown): value is PublicDeliveryZoneRecord {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value["id"]) &&
    UUID_PATTERN.test(value["id"]) &&
    isNonEmptyString(value["restaurant_id"]) &&
    UUID_PATTERN.test(value["restaurant_id"]) &&
    isNonEmptyString(value["branch_id"]) &&
    UUID_PATTERN.test(value["branch_id"]) &&
    isNonEmptyString(value["name_ar"]) &&
    value["name_ar"].length <= 160 &&
    isNonEmptyString(value["name_en"]) &&
    value["name_en"].length <= 160 &&
    parseNonNegativeDecimal(value["delivery_fee"]) !== null &&
    parseNonNegativeDecimal(value["minimum_order"]) !== null &&
    value["is_published"] === true
  );
}

function hasCurrencyPrecision(value: string, minorUnits: number): boolean {
  if (!Number.isInteger(minorUnits) || minorUnits < 0 || minorUnits > 4) return false;
  const [whole = "", fraction = ""] = value.split(".");
  return whole.length <= 15 && fraction.length <= minorUnits;
}

function isPublicCategoryRecord(value: unknown): value is PublicCategoryRecord {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value["id"]) &&
    isNonEmptyString(value["restaurant_id"]) &&
    isNonEmptyString(value["name_ar"]) &&
    isNonEmptyString(value["name_en"]) &&
    isInteger(value["sort_order"]) &&
    value["is_published"] === true
  );
}

function isPublicMenuItemRow(value: unknown): value is PublicMenuItemRow {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value["id"]) &&
    isNonEmptyString(value["restaurant_id"]) &&
    isNonEmptyString(value["category_id"]) &&
    isNonEmptyString(value["name_ar"]) &&
    isNonEmptyString(value["name_en"]) &&
    typeof value["description_ar"] === "string" &&
    typeof value["description_en"] === "string" &&
    parseNonNegativeDecimal(value["price"]) !== null &&
    isBoolean(value["is_available"]) &&
    isInteger(value["sort_order"]) &&
    (value["image_path"] === null ||
      isCatalogImagePath(value["image_path"], String(value["restaurant_id"]), "menu-item")) &&
    value["is_published"] === true
  );
}

function isPublicMenuItemModifierGroupRow(value: unknown): value is PublicMenuItemModifierGroupRow {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value["id"]) &&
    isNonEmptyString(value["restaurant_id"]) &&
    isNonEmptyString(value["menu_item_id"]) &&
    isNonEmptyString(value["modifier_group_id"]) &&
    isInteger(value["sort_order"]) &&
    value["is_published"] === true
  );
}

function isPublicModifierGroupRow(value: unknown): value is PublicModifierGroupRow {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value["id"]) &&
    isNonEmptyString(value["restaurant_id"]) &&
    isNonEmptyString(value["name_ar"]) &&
    isNonEmptyString(value["name_en"]) &&
    isInteger(value["min_selections"]) &&
    isInteger(value["max_selections"]) &&
    value["min_selections"] >= 0 &&
    value["max_selections"] >= value["min_selections"] &&
    value["is_published"] === true
  );
}

function isPublicModifierOptionRow(value: unknown): value is PublicModifierOptionRow {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value["id"]) &&
    isNonEmptyString(value["restaurant_id"]) &&
    isNonEmptyString(value["modifier_group_id"]) &&
    isNonEmptyString(value["name_ar"]) &&
    isNonEmptyString(value["name_en"]) &&
    parseNonNegativeDecimal(value["price_delta"]) !== null &&
    isBoolean(value["is_available"]) &&
    value["is_published"] === true
  );
}

function isPublicIngredient(value: unknown): value is PublicIngredient {
  if (!isRecord(value)) return false;
  const allergenCode = value["allergen_code"];
  return (
    isNonEmptyString(value["id"]) &&
    UUID_PATTERN.test(value["id"]) &&
    isNonEmptyString(value["restaurant_id"]) &&
    UUID_PATTERN.test(value["restaurant_id"]) &&
    isNonEmptyString(value["name_ar"]) &&
    value["name_ar"].length <= 160 &&
    isNonEmptyString(value["name_en"]) &&
    value["name_en"].length <= 160 &&
    (allergenCode === null || (typeof allergenCode === "string" && allergenCode.length <= 80)) &&
    value["is_published"] === true
  );
}

function isPublicMenuItemIngredientRow(value: unknown): value is PublicMenuItemIngredientRow {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value["id"]) &&
    UUID_PATTERN.test(value["id"]) &&
    isNonEmptyString(value["restaurant_id"]) &&
    UUID_PATTERN.test(value["restaurant_id"]) &&
    isNonEmptyString(value["menu_item_id"]) &&
    UUID_PATTERN.test(value["menu_item_id"]) &&
    isNonEmptyString(value["ingredient_id"]) &&
    UUID_PATTERN.test(value["ingredient_id"]) &&
    isBoolean(value["is_removable"]) &&
    value["is_published"] === true
  );
}

/**
 * Fetches one restaurant's publicly visible operational catalog.
 *
 * This is read-only. RLS policies remain the authorization boundary; the
 * restaurant UUID filter only reduces the response and is not a permission.
 * Image paths are validated against their restaurant tenant before reaching UI code.
 * Public bucket URLs expose only deliberately public catalogue imagery.
 */
export async function fetchPublishedRestaurantCatalog(
  restaurantId: string,
  currencyCode: string,
  options?: PublicCatalogPageOptions,
): Promise<PublicRestaurantCatalog> {
  if (!UUID_PATTERN.test(restaurantId)) {
    throw new PublicCatalogError("A valid restaurant ID is required to read its catalog.");
  }
  const normalizedCurrencyCode = currencyCode.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalizedCurrencyCode)) {
    throw new PublicCatalogError("A valid ISO currency code is required to read the catalog.");
  }

  const restaurantFilter = { restaurant_id: `eq.${restaurantId}` };
  const serviceArea = options?.serviceArea;
  if (serviceArea !== undefined && !isLocationId(serviceArea)) {
    throw new PublicCatalogError(
      "A valid service area is required to read the restaurant catalogue.",
    );
  }
  const selectedMenuItemIds =
    options?.menuItemIds === undefined ? null : normalizeCartMenuItemIds(options.menuItemIds);
  const menuItemFilters = {
    ...restaurantFilter,
    is_published: "eq.true",
    ...(selectedMenuItemIds ? { id: inFilter(selectedMenuItemIds) } : {}),
  };
  const menuItemChildFilters = {
    ...restaurantFilter,
    is_published: "eq.true",
    ...(selectedMenuItemIds ? { menu_item_id: inFilter(selectedMenuItemIds) } : {}),
  };
  const currencyOptions: PublicCatalogPageOptions = {
    page: 0,
    pageSize: 1,
    ...(options?.signal ? { signal: options.signal } : {}),
  };
  // Child relationships must not share the menu page offset: doing so could
  // return a menu page without the modifier groups/options linked to its rows.
  const relatedDataOptions: PublicCatalogPageOptions = {
    page: 0,
    pageSize: MAX_CATALOG_PAGE_SIZE,
    ...(options?.signal ? { signal: options.signal } : {}),
  };
  const [
    currencyRows,
    branches,
    menuRows,
    assignments,
    businessHourRows,
    deliveryZoneRows,
    menuItemIngredientRows,
  ] = await Promise.all([
    fetchPublicRows(
      "currencies",
      "code,minor_units",
      { code: "eq." + normalizedCurrencyCode },
      "code.asc",
      currencyOptions,
      isPublicCurrencyRecord,
      { defaultPageSize: 1, maxPageSize: 1 },
    ),
    fetchPublicRows(
      "branches",
      "id,restaurant_id,name_ar,name_en,public_address_ar,public_address_en,timezone,service_area,is_published,accepts_dine_in",
      {
        ...restaurantFilter,
        is_published: "eq.true",
        ...(serviceArea ? { service_area: "eq." + serviceArea } : {}),
      },
      "name_ar.asc,id.asc",
      relatedDataOptions,
      isPublicBranchRecord,
    ),
    fetchPublicRows(
      "menu_items",
      "id,restaurant_id,category_id,name_ar,name_en,description_ar,description_en,price::text,is_available,sort_order,image_path,is_published",
      menuItemFilters,
      "sort_order.asc,name_ar.asc,id.asc",
      options,
      isPublicMenuItemRow,
    ),
    fetchPublicRows(
      "menu_item_modifier_groups",
      "id,restaurant_id,menu_item_id,modifier_group_id,sort_order,is_published",
      menuItemChildFilters,
      "sort_order.asc,id.asc",
      relatedDataOptions,
      isPublicMenuItemModifierGroupRow,
    ),
    fetchPublicRows(
      "business_hours",
      "id,restaurant_id,branch_id,weekday,opens_at,closes_at,closes_next_day,is_published",
      { ...restaurantFilter, is_published: "eq.true" },
      "branch_id.asc,weekday.asc,opens_at.asc,id.asc",
      relatedDataOptions,
      isPublicBusinessHourRecord,
    ),
    fetchPublicRows(
      "delivery_zones",
      "id,restaurant_id,branch_id,name_ar,name_en,delivery_fee::text,minimum_order::text,is_published",
      { ...restaurantFilter, is_published: "eq.true" },
      "branch_id.asc,name_ar.asc,id.asc",
      relatedDataOptions,
      isPublicDeliveryZoneRecord,
    ),
    fetchPublicRows(
      "menu_item_ingredients",
      "id,restaurant_id,menu_item_id,ingredient_id,is_removable,is_published",
      menuItemChildFilters,
      "menu_item_id.asc,id.asc",
      relatedDataOptions,
      isPublicMenuItemIngredientRow,
    ),
  ]);

  const scopedCategoryIds =
    selectedMenuItemIds === null ? null : [...new Set(menuRows.map((item) => item.category_id))];
  const scopedModifierGroupIds =
    selectedMenuItemIds === null
      ? null
      : [...new Set(assignments.map((assignment) => assignment.modifier_group_id))];
  const scopedIngredientIds =
    selectedMenuItemIds === null
      ? null
      : [...new Set(menuItemIngredientRows.map((assignment) => assignment.ingredient_id))];

  // For cart revalidation, fetch the exact dependency records referenced by
  // the selected menu items instead of an unrelated first page of tenant data.
  const [categories, groups, optionsRows, ingredientRows] = await Promise.all([
    scopedCategoryIds === null
      ? fetchPublicRows(
          "categories",
          "id,restaurant_id,name_ar,name_en,sort_order,is_published",
          { ...restaurantFilter, is_published: "eq.true" },
          "sort_order.asc,name_ar.asc,id.asc",
          relatedDataOptions,
          isPublicCategoryRecord,
        )
      : scopedCategoryIds.length === 0
        ? Promise.resolve([] as PublicCategoryRecord[])
        : fetchPublicRows(
            "categories",
            "id,restaurant_id,name_ar,name_en,sort_order,is_published",
            { ...restaurantFilter, is_published: "eq.true", id: inFilter(scopedCategoryIds) },
            "sort_order.asc,name_ar.asc,id.asc",
            relatedDataOptions,
            isPublicCategoryRecord,
          ),
    scopedModifierGroupIds === null
      ? fetchPublicRows(
          "modifier_groups",
          "id,restaurant_id,name_ar,name_en,min_selections,max_selections,is_published",
          { ...restaurantFilter, is_published: "eq.true" },
          "name_ar.asc,id.asc",
          relatedDataOptions,
          isPublicModifierGroupRow,
        )
      : scopedModifierGroupIds.length === 0
        ? Promise.resolve([] as PublicModifierGroupRow[])
        : fetchPublicRows(
            "modifier_groups",
            "id,restaurant_id,name_ar,name_en,min_selections,max_selections,is_published",
            { ...restaurantFilter, is_published: "eq.true", id: inFilter(scopedModifierGroupIds) },
            "name_ar.asc,id.asc",
            relatedDataOptions,
            isPublicModifierGroupRow,
          ),
    scopedModifierGroupIds === null
      ? fetchPublicRows(
          "modifier_options",
          "id,restaurant_id,modifier_group_id,name_ar,name_en,price_delta::text,is_available,is_published",
          { ...restaurantFilter, is_published: "eq.true" },
          "name_ar.asc,id.asc",
          relatedDataOptions,
          isPublicModifierOptionRow,
        )
      : scopedModifierGroupIds.length === 0
        ? Promise.resolve([] as PublicModifierOptionRow[])
        : fetchPublicRows(
            "modifier_options",
            "id,restaurant_id,modifier_group_id,name_ar,name_en,price_delta::text,is_available,is_published",
            {
              ...restaurantFilter,
              is_published: "eq.true",
              modifier_group_id: inFilter(scopedModifierGroupIds),
            },
            "name_ar.asc,id.asc",
            relatedDataOptions,
            isPublicModifierOptionRow,
          ),
    scopedIngredientIds === null
      ? fetchPublicRows(
          "ingredients",
          "id,restaurant_id,name_ar,name_en,allergen_code,is_published",
          { ...restaurantFilter, is_published: "eq.true" },
          "name_ar.asc,id.asc",
          relatedDataOptions,
          isPublicIngredient,
        )
      : scopedIngredientIds.length === 0
        ? Promise.resolve([] as PublicIngredient[])
        : fetchPublicRows(
            "ingredients",
            "id,restaurant_id,name_ar,name_en,allergen_code,is_published",
            { ...restaurantFilter, is_published: "eq.true", id: inFilter(scopedIngredientIds) },
            "name_ar.asc,id.asc",
            relatedDataOptions,
            isPublicIngredient,
          ),
  ]);

  const currency = currencyRows[0];
  if (!currency) {
    throw new PublicCatalogError(
      "Currency metadata for " + normalizedCurrencyCode + " is not available.",
    );
  }

  const publicBranchIds = new Set(
    branches.filter((branch) => branch.restaurant_id === restaurantId).map((branch) => branch.id),
  );
  const businessHours = businessHourRows.filter(
    (hour) => hour.restaurant_id === restaurantId && publicBranchIds.has(hour.branch_id),
  );
  const deliveryZones = deliveryZoneRows.filter(
    (zone) =>
      zone.restaurant_id === restaurantId &&
      publicBranchIds.has(zone.branch_id) &&
      hasCurrencyPrecision(zone.delivery_fee, currency.minor_units) &&
      hasCurrencyPrecision(zone.minimum_order, currency.minor_units),
  );
  const categoryIds = new Set(categories.map((category) => category.id));
  const ingredientRowsById = new Map(
    ingredientRows
      .filter((ingredient) => ingredient.restaurant_id === restaurantId)
      .map((ingredient) => [ingredient.id, ingredient]),
  );
  const ingredientsByMenuItemId = new Map<string, PublicMenuItemIngredient[]>();
  for (const assignment of menuItemIngredientRows) {
    if (assignment.restaurant_id !== restaurantId) continue;
    const ingredient = ingredientRowsById.get(assignment.ingredient_id);
    if (!ingredient) continue;
    const bucket = ingredientsByMenuItemId.get(assignment.menu_item_id) ?? [];
    bucket.push({
      id: assignment.id,
      is_removable: assignment.is_removable,
      ingredient,
    });
    ingredientsByMenuItemId.set(assignment.menu_item_id, bucket);
  }

  const groupRowsById = new Map(groups.map((group) => [group.id, group]));
  const optionsByGroupId = new Map<string, PublicModifierOption[]>();
  for (const option of optionsRows) {
    const bucket = optionsByGroupId.get(option.modifier_group_id) ?? [];
    bucket.push(option);
    optionsByGroupId.set(option.modifier_group_id, bucket);
  }

  const assignmentsByMenuItemId = new Map<string, PublicMenuItemModifierGroup[]>();
  for (const assignment of assignments) {
    const group = groupRowsById.get(assignment.modifier_group_id);
    if (!group) continue;
    const bucket = assignmentsByMenuItemId.get(assignment.menu_item_id) ?? [];
    bucket.push({
      id: assignment.id,
      sort_order: assignment.sort_order,
      group: {
        ...group,
        options: optionsByGroupId.get(group.id) ?? [],
      },
    });
    assignmentsByMenuItemId.set(assignment.menu_item_id, bucket);
  }

  const menuItems: PublicMenuItem[] = menuRows.flatMap((item) => {
    if (!categoryIds.has(item.category_id)) return [];
    return [
      {
        ...item,
        modifier_groups: (assignmentsByMenuItemId.get(item.id) ?? []).sort(
          (left, right) => left.sort_order - right.sort_order || left.id.localeCompare(right.id),
        ),
        ingredients: (ingredientsByMenuItemId.get(item.id) ?? []).sort(
          (left, right) =>
            left.ingredient.name_ar.localeCompare(right.ingredient.name_ar) ||
            left.id.localeCompare(right.id),
        ),
      },
    ];
  });

  return { currency, branches, businessHours, deliveryZones, categories, menuItems };
}
