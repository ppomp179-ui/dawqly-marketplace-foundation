import { Blob as NodeBlob } from "node:buffer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CATALOG_IMAGE_BUCKET,
  CatalogImageStorageError,
  MAX_CATALOG_IMAGE_BYTES,
  deleteCatalogImage,
  getPublicCatalogImageUrl,
  isCatalogImagePath,
  uploadCatalogImage,
  type CatalogImageStorageConfig,
} from "@/lib/catalog-image-storage";

const USER_ID = "a1000000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "a1000000-0000-4000-8000-000000000002";
const IMAGE_ID = "a1000000-0000-4000-8000-000000000003";
const OTHER_RESTAURANT_ID = "a1990000-0000-4000-8000-000000000099";
const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "authenticated" }))}.signature`;
const CONFIG: CatalogImageStorageConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
  accessToken: ACCESS_TOKEN,
  userId: USER_ID,
};

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const AVIF_COMPATIBLE_BRAND_SIGNATURE = [
  0x00, 0x00, 0x00, 0x18,
  0x66, 0x74, 0x79, 0x70,
  0x6d, 0x69, 0x66, 0x31,
  0x00, 0x00, 0x00, 0x00,
  0x61, 0x76, 0x69, 0x66,
];

function imageBlob(signature = PNG_SIGNATURE, size = 24, type = "image/png"): Blob {
  const bytes = new Uint8Array(size);
  bytes.set(signature.slice(0, size));
  return new NodeBlob([bytes], { type }) as unknown as Blob;
}

function okResponse(): Response {
  return new Response(JSON.stringify({ Key: "stored" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("catalog image Storage adapter", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_SUPABASE_URL", CONFIG.url);
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", CONFIG.publishableKey);
    vi.stubGlobal("crypto", { randomUUID: () => IMAGE_ID });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("accepts only UUID-v4 object paths for the requested tenant and folder", () => {
    expect(
      isCatalogImagePath(
        `${RESTAURANT_ID}/menu-items/${IMAGE_ID}.webp`,
        RESTAURANT_ID,
        "menu-item",
      ),
    ).toBe(true);
    expect(
      isCatalogImagePath(
        `${RESTAURANT_ID}/restaurants/${IMAGE_ID}.webp`,
        RESTAURANT_ID,
        "menu-item",
      ),
    ).toBe(false);
    expect(
      isCatalogImagePath(`${OTHER_RESTAURANT_ID}/menu-items/${IMAGE_ID}.webp`, RESTAURANT_ID),
    ).toBe(false);
    expect(isCatalogImagePath("../other-tenant/menu-items/image.png", RESTAURANT_ID)).toBe(false);
    expect(isCatalogImagePath(`${RESTAURANT_ID}/menu-items/${IMAGE_ID}.svg`, RESTAURANT_ID)).toBe(
      false,
    );
  });

  it("constructs public image URLs only for validated paths and a trusted Supabase origin", () => {
    const path = `${RESTAURANT_ID}/restaurants/${IMAGE_ID}.webp`;
    const url = getPublicCatalogImageUrl(path, RESTAURANT_ID, "restaurant-cover");
    expect(url).toBe(
      `https://example.supabase.co/storage/v1/object/public/${CATALOG_IMAGE_BUCKET}/${path}`,
    );
    expect(getPublicCatalogImageUrl(path, OTHER_RESTAURANT_ID, "restaurant-cover")).toBeNull();

    vi.stubEnv("VITE_SUPABASE_URL", "https://attacker.example");
    expect(getPublicCatalogImageUrl(path, RESTAURANT_ID, "restaurant-cover")).toBeNull();
  });

  it("uploads a verified PNG using only the publishable key and matching user token", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(okResponse());
    const path = await uploadCatalogImage(
      CONFIG,
      RESTAURANT_ID,
      "menu-item",
      imageBlob() as Blob & { type: string },
      fetcher,
    );

    expect(path).toBe(`${RESTAURANT_ID}/menu-items/${IMAGE_ID}.png`);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).pathname).toBe(
      `/storage/v1/object/${CATALOG_IMAGE_BUCKET}/${path}`,
    );
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${CONFIG.accessToken}`,
      "Content-Type": "image/png",
      "x-upsert": "false",
    });
    expect(init?.body).toBeInstanceOf(NodeBlob);
  });

  it("accepts AVIF files that declare avif as a compatible ISO-BMFF brand", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(okResponse());
    const path = await uploadCatalogImage(
      CONFIG,
      RESTAURANT_ID,
      "menu-item",
      imageBlob(AVIF_COMPATIBLE_BRAND_SIGNATURE, 24, "image/avif"),
      fetcher,
    );

    expect(path).toBe(`${RESTAURANT_ID}/menu-items/${IMAGE_ID}.avif`);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("rejects unsupported MIME types, false file signatures and oversized images before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      uploadCatalogImage(
        CONFIG,
        RESTAURANT_ID,
        "menu-item",
        imageBlob(PNG_SIGNATURE, 24, "image/gif"),
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      uploadCatalogImage(
        CONFIG,
        RESTAURANT_ID,
        "menu-item",
        imageBlob([0, 1, 2, 3, 4, 5, 6, 7], 24),
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      uploadCatalogImage(
        CONFIG,
        RESTAURANT_ID,
        "menu-item",
        imageBlob(PNG_SIGNATURE, MAX_CATALOG_IMAGE_BYTES + 1),
        fetcher,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects privileged keys, mismatched tokens, invalid tenants and unsafe origins", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const serviceToken = `header.${btoa(JSON.stringify({ sub: USER_ID, role: "service_role" }))}.signature`;
    const mismatched = `header.${btoa(JSON.stringify({ sub: OTHER_RESTAURANT_ID, role: "authenticated" }))}.signature`;
    const configs = [
      { ...CONFIG, publishableKey: "sb_secret_do-not-use-in-browser" },
      { ...CONFIG, accessToken: serviceToken },
      { ...CONFIG, accessToken: mismatched },
      { ...CONFIG, url: "https://attacker.example" },
    ];
    for (const config of configs) {
      await expect(
        uploadCatalogImage(config, RESTAURANT_ID, "menu-item", imageBlob(), fetcher),
      ).rejects.toBeInstanceOf(CatalogImageStorageError);
    }
    const deniedByTenantPolicy = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("row-level security denied", { status: 403 }));
    await expect(
      uploadCatalogImage(
        CONFIG,
        OTHER_RESTAURANT_ID,
        "menu-item",
        imageBlob(),
        deniedByTenantPolicy,
      ),
    ).rejects.toMatchObject({ code: "auth", status: 403 });
    expect(deniedByTenantPolicy).toHaveBeenCalledOnce();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("deletes only a valid object path from the same tenant using the Storage API", async () => {
    const path = `${RESTAURANT_ID}/menu-items/${IMAGE_ID}.png`;
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(okResponse());
    await expect(
      deleteCatalogImage(CONFIG, RESTAURANT_ID, path, "menu-item", fetcher),
    ).resolves.toBeUndefined();

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(new URL(String(url)).pathname).toBe(`/storage/v1/object/${CATALOG_IMAGE_BUCKET}`);
    expect(init?.method).toBe("DELETE");
    expect(init?.headers).toMatchObject({
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${CONFIG.accessToken}`,
    });
    expect(JSON.parse(String(init?.body))).toEqual({ prefixes: [path] });

    const invalid = vi.fn<typeof fetch>();
    await expect(
      deleteCatalogImage(
        CONFIG,
        RESTAURANT_ID,
        `${OTHER_RESTAURANT_ID}/menu-items/${IMAGE_ID}.png`,
        undefined,
        invalid,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(invalid).not.toHaveBeenCalled();
  });
});
