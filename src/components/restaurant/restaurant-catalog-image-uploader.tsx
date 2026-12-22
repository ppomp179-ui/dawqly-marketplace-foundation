import { useState, type ChangeEvent } from "react";

import {
  getPublicCatalogImageUrl,
  uploadCatalogImage,
  deleteCatalogImage,
  type CatalogImageKind,
  type CatalogImageStorageConfig,
} from "@/lib/catalog-image-storage";

export type RestaurantCatalogImageUploaderProps = {
  config: CatalogImageStorageConfig;
  restaurantId: string;
  kind: CatalogImageKind;
  currentPath: string | null;
  isArabic: boolean;
  disabled?: boolean;
  onSaved: (path: string) => Promise<void>;
};

export function RestaurantCatalogImageUploader({
  config,
  restaurantId,
  kind,
  currentPath,
  isArabic,
  disabled = false,
  onSaved,
}: RestaurantCatalogImageUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const previewUrl = getPublicCatalogImageUrl(currentPath, restaurantId, kind);
  const label =
    kind === "restaurant-cover"
      ? isArabic
        ? "صورة غلاف المطعم"
        : "Restaurant cover image"
      : isArabic
        ? "صورة الوجبة"
        : "Menu item image";

  async function onSelectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || uploading || disabled) return;

    setUploading(true);
    setError(null);
    setMessage(null);
    let uploadedPath: string | null = null;
    try {
      uploadedPath = await uploadCatalogImage(config, restaurantId, kind, file);
      await onSaved(uploadedPath);
      if (currentPath && currentPath !== uploadedPath) {
        try {
          await deleteCatalogImage(config, restaurantId, currentPath, kind);
        } catch {
          // Keep the newly saved reference. An inaccessible old object is an orphan,
          // not a reason to roll back a successful catalog update.
        }
      }
      setMessage(isArabic ? "تم رفع الصورة وحفظها." : "Image uploaded and saved.");
    } catch (cause) {
      // The database write may have committed even when its HTTP response was lost.
      // Retain the new object until the catalog reference can be verified; an orphan
      // is safer than deleting an image that may already be referenced by a live row.
      setError(
        uploadedPath
          ? isArabic
            ? "تم رفع الصورة، لكن تعذر تأكيد حفظ مرجعها. حدّث الصفحة للتحقق قبل إعادة المحاولة؛ احتفظنا بالملف لتجنب حذف صورة ربما تم ربطها بالفعل."
            : "The image uploaded, but the catalog update could not be confirmed. Refresh to verify before retrying; the file was kept to avoid deleting an image that may already be referenced."
          : cause instanceof Error
            ? cause.message
            : isArabic
              ? "تعذر رفع الصورة."
              : "The image could not be uploaded.",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-border bg-secondary/20 p-3">
      <div className="flex flex-wrap items-center gap-3">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={label}
            loading="lazy"
            decoding="async"
            className="size-20 rounded-lg border border-border object-cover"
          />
        ) : (
          <div
            aria-label={isArabic ? "لا توجد صورة" : "No image"}
            className="flex size-20 items-center justify-center rounded-lg border border-dashed border-border bg-background text-center text-[10px] text-muted-foreground"
          >
            {isArabic ? "لا توجد صورة" : "No image"}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <label className="block text-sm font-semibold text-foreground">{label}</label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.png,.webp,.avif"
            onChange={(event) => void onSelectFile(event)}
            disabled={disabled || uploading}
            aria-label={label}
            className="mt-2 block w-full min-w-0 text-xs text-muted-foreground file:me-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-2 file:text-xs file:font-semibold file:text-foreground disabled:opacity-60"
          />
          <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
            {isArabic
              ? "JPEG أو PNG أو WebP أو AVIF، بحد أقصى 5 ميغابايت. الصورة عامة لمن يملك رابطها."
              : "JPEG, PNG, WebP or AVIF, up to 5 MiB. Anyone with the image URL can view it."}
          </p>
        </div>
      </div>
      {uploading ? (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {isArabic ? "جارٍ رفع الصورة وحفظها..." : "Uploading and saving image..."}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="mt-2 text-xs text-primary">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
