/**
 * Minimal, dependency-free Supabase PostgREST reader for public catalog data.
 *
 * This module is intentionally read-only and safe for browser use:
 * - only Supabase project URL + publishable/anon key are accepted;
 * - no service-role secret is allowed here;
 * - public RLS policies remain the authorization boundary.
 *
 * It is not yet wired into the prototype pages. Connect it only after the
 * frontend/database field mapping and loading/error UX are reviewed.
 */

export type PublicRestaurantRecord = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  currency_code: string;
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
export async function fetchPublishedRestaurants(options?: {
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
}): Promise<PublicRestaurantRecord[]> {
  const config = readConfig();
  if (!config) {
    throw new PublicCatalogError(
      "Public catalog is not configured. Set the Supabase URL and publishable key.",
    );
  }

  const page = Math.max(0, Math.floor(options?.page ?? 0));
  const pageSize = Math.min(50, Math.max(1, Math.floor(options?.pageSize ?? 20)));
  const from = page * pageSize;
  const to = from + pageSize - 1;

  const endpoint = new URL("/rest/v1/restaurants", config.url);
  endpoint.searchParams.set(
    "select",
    "id,slug,name_ar,name_en,description_ar,description_en,currency_code,is_published",
  );
  endpoint.searchParams.set("is_published", "eq.true");
  endpoint.searchParams.set("order", "name_ar.asc");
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

  return payload.filter(isPublicRestaurantRecord);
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
    record["is_published"] === true
  );
}
