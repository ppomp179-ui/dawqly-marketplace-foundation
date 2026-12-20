import type { AuthConfig } from "@/lib/auth-client";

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
  currency_minor_units: number;
  is_published: boolean;
  role: RestaurantRole;
  branches: WorkspaceBranch[];
  categories: WorkspaceCategory[];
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
  price: string;
  is_available: boolean;
  sort_order: number;
  is_published: boolean;
};

export type WorkspaceData = {
  restaurants: WorkspaceRestaurant[];
};

export type BranchInput = {
  name_ar: string;
  name_en: string;
  public_address_ar?: string;
  public_address_en?: string;
  timezone?: string;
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
  method?: "GET" | "POST" | "PATCH";
  body?: Record<string, unknown>;
  signal?: AbortSignal | undefined;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isText(value: unknown, maxLength = 500): value is string {
  return typeof value === "string" && value.length <= maxLength;
}

function isSafePublicKey(value: string): boolean {
  const key = value.trim();
  if (key.startsWith("sb_publishable_")) return true;
  if (key.startsWith("sb_secret_")) return false;
  const parts = key.split(".");
  if (parts.length !== 3 || !parts[1]) return false;
  try {
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    const claims: unknown = JSON.parse(globalThis.atob(padded));
    return isRecord(claims) && claims["role"] === "anon";
  } catch {
    return false;
  }
}

function validateConfig(config: RestaurantWorkspaceConfig): URL {
  if (
    !config.url.trim() ||
    !config.publishableKey.trim() ||
    !isSafePublicKey(config.publishableKey) ||
    config.accessToken.trim().length < 20 ||
    config.accessToken.startsWith("sb_secret_") ||
    !UUID.test(config.userId)
  ) {
    throw new RestaurantWorkspaceError(
      "Restaurant workspace configuration is incomplete.",
      "configuration",
    );
  }

  try {
    const url = new URL(config.url);
    const safeHost = url.protocol === "https:" && url.hostname.endsWith(".supabase.co");
    const localHost =
      url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((!safeHost && !localHost) || url.username || url.password) {
      throw new Error("Unsafe URL");
    }
    return new URL(url.origin);
  } catch {
    throw new RestaurantWorkspaceError("The Supabase project URL is invalid.", "configuration");
  }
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
): Omit<WorkspaceRestaurant, "currency_minor_units" | "branches" | "categories" | "menuItems"> {
  if (
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    !isText(value["slug"], 120) ||
    !isText(value["name_ar"], 160) ||
    !isText(value["name_en"], 160) ||
    !isText(value["description_ar"], 2000) ||
    !isText(value["description_en"], 2000) ||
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
    typeof value["is_published"] !== "boolean"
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

function parseMenuItem(value: Record<string, unknown>, restaurantId: string): WorkspaceMenuItem {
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
    price: value["price"],
    sort_order: value["sort_order"] as number,
    is_available: value["is_available"],
    is_published: value["is_published"],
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
      select: "id,slug,name_ar,name_en,description_ar,description_en,currency_code,is_published",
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
      const [branchesPayload, categoriesPayload, menuItemsPayload] = await Promise.all([
        request(
          config,
          "branches",
          {
            select:
              "id,restaurant_id,name_ar,name_en,public_address_ar,public_address_en,timezone,is_published",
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
              "id,restaurant_id,category_id,name_ar,name_en,description_ar,description_en,price::text,sort_order,is_available,is_published",
            ...baseFilters,
            order: "sort_order.asc,name_ar.asc,id.asc",
            limit: String(RECORD_LIMIT),
          },
          { signal: options.signal },
          fetcher,
        ),
      ]);
      const branches = requireRows(branchesPayload, "branch").map((row) =>
        parseBranch(row, restaurant.id),
      );
      const categories = requireRows(categoriesPayload, "category").map((row) =>
        parseCategory(row, restaurant.id),
      );
      const menuItems = requireRows(menuItemsPayload, "menu item").map((row) =>
        parseMenuItem(row, restaurant.id),
      );
      const categoryIds = new Set(categories.map((category) => category.id));
      if (menuItems.some((item) => !categoryIds.has(item.category_id))) {
        throw new RestaurantWorkspaceError(
          "A menu item refers to a category outside the restaurant.",
          "server",
        );
      }
      const currencyMinorUnits = minorUnits.get(restaurant.currency_code);
      if (currencyMinorUnits === undefined) {
        throw new RestaurantWorkspaceError(
          "Restaurant currency metadata is unavailable.",
          "server",
        );
      }
      return {
        ...restaurant,
        currency_minor_units: currencyMinorUnits,
        branches,
        categories,
        menuItems,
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
  const payload = await request(
    config,
    "branches",
    {
      select:
        "id,restaurant_id,name_ar,name_en,public_address_ar,public_address_en,timezone,is_published",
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
        is_published: input.is_published ?? false,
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
  if (patch.is_published !== undefined) body["is_published"] = patch.is_published;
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
        "id,restaurant_id,name_ar,name_en,public_address_ar,public_address_en,timezone,is_published",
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
        "id,restaurant_id,category_id,name_ar,name_en,description_ar,description_en,price::text,sort_order,is_available,is_published",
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
  const item = parseMenuItem(requireMutationRow(payload, "menu item"), restaurantId);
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
  >,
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
  if (Object.keys(body).length === 0)
    throw new RestaurantWorkspaceError("No menu item changes were supplied.", "invalid");
  const payload = await request(
    config,
    "menu_items",
    {
      id: `eq.${itemId}`,
      restaurant_id: `eq.${restaurantId}`,
      select:
        "id,restaurant_id,category_id,name_ar,name_en,description_ar,description_en,price::text,sort_order,is_available,is_published",
    },
    { method: "PATCH", body },
    fetcher,
  );
  const item = parseMenuItem(requireMutationRow(payload, "menu item"), restaurantId);
  if (item.id !== itemId || item.restaurant_id !== restaurantId) {
    throw new RestaurantWorkspaceError(
      "The updated menu item does not belong to this restaurant.",
      "server",
    );
  }
  return item;
}
