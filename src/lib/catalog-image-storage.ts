import type { AuthConfig } from "@/lib/auth-client";
import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

export const CATALOG_IMAGE_BUCKET = "dawqly-public-catalog";
export const MAX_CATALOG_IMAGE_BYTES = 5 * 1024 * 1024;

export type CatalogImageKind = "restaurant-cover" | "menu-item";
export type CatalogImageStorageConfig = AuthConfig & {
  accessToken: string;
  userId: string;
};

export class CatalogImageStorageError extends Error {
  constructor(
    message: string,
    public readonly code: "configuration" | "invalid" | "auth" | "network" | "server",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "CatalogImageStorageError";
  }
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EXTENSION_BY_MIME: Readonly<Record<string, string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

function folderForKind(kind: CatalogImageKind): "restaurants" | "menu-items" {
  return kind === "restaurant-cover" ? "restaurants" : "menu-items";
}

export function isCatalogImagePath(
  value: unknown,
  restaurantId: string,
  kind?: CatalogImageKind,
): value is string {
  if (typeof value !== "string" || !UUID_V4.test(restaurantId)) return false;
  const prefix = kind ? folderForKind(kind) : "(?:restaurants|menu-items)";
  return new RegExp(
    `^${restaurantId}/${prefix}/${UUID_V4.source.slice(1, -1)}\\.(?:jpg|jpeg|png|webp|avif)$`,
    "i",
  ).test(value);
}

function encodeObjectPath(path: string): string {
  return path
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function getClientOrigin(url: string, allowLoopback = false): URL {
  const origin = getTrustedSupabaseOrigin(url, { allowLoopback });
  if (!origin) {
    throw new CatalogImageStorageError(
      "A trusted Supabase HTTPS origin is required.",
      "configuration",
    );
  }
  return origin;
}

function validateAuthenticatedConfig(config: CatalogImageStorageConfig): URL {
  const origin = getClientOrigin(config.url, true);
  if (
    !isSupabasePublishableKey(config.publishableKey) ||
    !isAuthenticatedSupabaseUserToken(config.accessToken, config.userId) ||
    !UUID_V4.test(config.userId)
  ) {
    throw new CatalogImageStorageError(
      "Catalog image uploads require a matching authenticated user session and a publishable key.",
      "auth",
    );
  }
  return origin;
}

function isAllowedImageSignature(mimeType: string, bytes: Uint8Array): boolean {
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    );
  }
  if (mimeType === "image/avif") {
    if (bytes.length < 16 || String.fromCharCode(...bytes.slice(4, 8)) !== "ftyp") {
      return false;
    }
    const boxSize =
      ((bytes[0] ?? 0) << 24) |
      ((bytes[1] ?? 0) << 16) |
      ((bytes[2] ?? 0) << 8) |
      (bytes[3] ?? 0);
    if (boxSize < 16) return false;

    // ISO-BMFF stores the major brand at byte 8, a four-byte minor version at
    // byte 12, then zero or more compatible brands beginning at byte 16.
    const brandLimit = Math.min(bytes.length, boxSize);
    for (let offset = 8; offset + 4 <= brandLimit; offset += offset === 8 ? 8 : 4) {
      const brand = String.fromCharCode(...bytes.slice(offset, offset + 4));
      if (brand === "avif" || brand === "avis") return true;
    }
    return false;
  }
  return false;
}

async function validateImageFile(file: Blob & { name?: string; type: string }): Promise<string> {
  const extension = EXTENSION_BY_MIME[file.type];
  if (!extension) {
    throw new CatalogImageStorageError("Choose a JPEG, PNG, WebP or AVIF image.", "invalid");
  }
  if (!Number.isInteger(file.size) || file.size < 1 || file.size > MAX_CATALOG_IMAGE_BYTES) {
    throw new CatalogImageStorageError("Image size must be between 1 byte and 5 MiB.", "invalid");
  }
  let signature: Uint8Array;
  try {
    signature = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  } catch {
    throw new CatalogImageStorageError("The selected image could not be read.", "invalid");
  }
  if (!isAllowedImageSignature(file.type, signature)) {
    throw new CatalogImageStorageError(
      "The image contents do not match the selected file type.",
      "invalid",
    );
  }
  return extension;
}

/** Return a public URL only for a valid image path belonging to the requested restaurant. */
export function getPublicCatalogImageUrl(
  path: string | null | undefined,
  restaurantId: string,
  kind?: CatalogImageKind,
): string | null {
  if (!path || !isCatalogImagePath(path, restaurantId, kind)) return null;
  const rawUrl = import.meta.env["VITE_SUPABASE_URL"]?.trim();
  const publicKey =
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"]?.trim() ||
    import.meta.env["VITE_SUPABASE_ANON_KEY"]?.trim();
  if (!rawUrl || !publicKey || !isSupabasePublishableKey(publicKey)) return null;
  const origin = getTrustedSupabaseOrigin(rawUrl);
  if (!origin) return null;
  return new URL(
    `/storage/v1/object/public/${CATALOG_IMAGE_BUCKET}/${encodeObjectPath(path)}`,
    origin,
  ).toString();
}

/**
 * Uploads a new immutable object path. Replacement uploads never overwrite existing
 * files; the caller updates the DB reference first, then removes the previous path.
 */
export async function uploadCatalogImage(
  config: CatalogImageStorageConfig,
  restaurantId: string,
  kind: CatalogImageKind,
  file: Blob & { name?: string; type: string },
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const origin = validateAuthenticatedConfig(config);
  if (!UUID_V4.test(restaurantId)) {
    throw new CatalogImageStorageError("Invalid restaurant identifier.", "invalid");
  }
  const extension = await validateImageFile(file);
  const randomId = globalThis.crypto?.randomUUID?.();
  if (!randomId || !UUID_V4.test(randomId)) {
    throw new CatalogImageStorageError("A secure UUID generator is unavailable.", "configuration");
  }
  const path = `${restaurantId}/${folderForKind(kind)}/${randomId}.${extension}`;
  const endpoint = new URL(
    `/storage/v1/object/${CATALOG_IMAGE_BUCKET}/${encodeObjectPath(path)}`,
    origin,
  );
  let response: Response;
  try {
    response = await fetcher(endpoint, {
      method: "POST",
      cache: "no-store",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": file.type,
        "Cache-Control": "31536000",
        "x-upsert": "false",
      },
      body: file,
    });
  } catch {
    throw new CatalogImageStorageError("Could not reach the image storage service.", "network");
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new CatalogImageStorageError(
        "Your account cannot upload this catalog image.",
        "auth",
        response.status,
      );
    }
    throw new CatalogImageStorageError(
      "The image storage service rejected the upload.",
      "server",
      response.status,
    );
  }
  return path;
}

/** Delete only a tenant-owned image path through the Storage API, never by SQL. */
export async function deleteCatalogImage(
  config: CatalogImageStorageConfig,
  restaurantId: string,
  path: string,
  kind?: CatalogImageKind,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const origin = validateAuthenticatedConfig(config);
  if (!isCatalogImagePath(path, restaurantId, kind)) {
    throw new CatalogImageStorageError(
      "The image path does not belong to this restaurant.",
      "invalid",
    );
  }
  const endpoint = new URL(`/storage/v1/object/${CATALOG_IMAGE_BUCKET}`, origin);
  let response: Response;
  try {
    response = await fetcher(endpoint, {
      method: "DELETE",
      cache: "no-store",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes: [path] }),
    });
  } catch {
    throw new CatalogImageStorageError("Could not reach the image storage service.", "network");
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new CatalogImageStorageError(
        "Your account cannot delete this catalog image.",
        "auth",
        response.status,
      );
    }
    throw new CatalogImageStorageError(
      "The image storage service rejected the deletion.",
      "server",
      response.status,
    );
  }
}
