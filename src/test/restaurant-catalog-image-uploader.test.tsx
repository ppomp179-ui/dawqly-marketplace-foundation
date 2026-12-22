import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RestaurantCatalogImageUploader } from "@/components/restaurant/restaurant-catalog-image-uploader";
import {
  deleteCatalogImage,
  getPublicCatalogImageUrl,
  uploadCatalogImage,
  type CatalogImageStorageConfig,
} from "@/lib/catalog-image-storage";

vi.mock("@/lib/catalog-image-storage", () => ({
  deleteCatalogImage: vi.fn(),
  getPublicCatalogImageUrl: vi.fn(),
  uploadCatalogImage: vi.fn(),
}));

const RESTAURANT_ID = "a1000000-0000-4000-8000-000000000002";
const OLD_PATH = `${RESTAURANT_ID}/menu-items/a1000000-0000-4000-8000-000000000003.jpg`;
const NEW_PATH = `${RESTAURANT_ID}/menu-items/a1000000-0000-4000-8000-000000000004.jpg`;
const CONFIG = {} as unknown as CatalogImageStorageConfig;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getPublicCatalogImageUrl).mockReturnValue(null);
  vi.mocked(deleteCatalogImage).mockResolvedValue(undefined);
  vi.mocked(uploadCatalogImage).mockResolvedValue(NEW_PATH);
});

describe("RestaurantCatalogImageUploader", () => {
  it("keeps the uploaded object when the catalog save result is ambiguous", async () => {
    const onSaved = vi.fn().mockRejectedValue(new Error("temporary network failure"));

    render(
      <RestaurantCatalogImageUploader
        config={CONFIG}
        restaurantId={RESTAURANT_ID}
        kind="menu-item"
        currentPath={OLD_PATH}
        isArabic
        onSaved={onSaved}
      />,
    );

    const file = new File(["test image"], "meal.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("صورة الوجبة"), {
      target: { files: [file] },
    });

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(NEW_PATH));

    expect(deleteCatalogImage).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("حدّث الصفحة للتحقق"),
    );
  });

  it("removes the previous object only after the new catalog reference is saved", async () => {
    const onSaved = vi.fn().mockResolvedValue(undefined);

    render(
      <RestaurantCatalogImageUploader
        config={CONFIG}
        restaurantId={RESTAURANT_ID}
        kind="menu-item"
        currentPath={OLD_PATH}
        isArabic
        onSaved={onSaved}
      />,
    );

    const file = new File(["test image"], "meal.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("صورة الوجبة"), {
      target: { files: [file] },
    });

    await waitFor(() =>
      expect(deleteCatalogImage).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        OLD_PATH,
        "menu-item",
      ),
    );
    expect(onSaved).toHaveBeenCalledWith(NEW_PATH);
    await waitFor(() => expect(screen.getByText("تم رفع الصورة وحفظها.")).toBeInTheDocument());
  });
});
