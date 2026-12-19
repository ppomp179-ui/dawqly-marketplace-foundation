/**
 * Public catalogue mode is deliberately opt-in.
 * Any missing or unrecognised value keeps the fictional demo experience.
 */
export function isLiveCatalogEnabled(): boolean {
  return import.meta.env["VITE_DAWQLY_CATALOG_MODE"]?.trim().toLowerCase() === "live";
}
