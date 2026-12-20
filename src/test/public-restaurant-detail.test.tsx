import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/contexts/locale-context";
import { PublicRestaurantDetail } from "@/components/marketplace/public-restaurant-detail";
import type {
  PublicMenuItem,
  PublicRestaurantCatalog,
  PublicRestaurantRecord,
} from "@/lib/supabase-public";

const mocks = vi.hoisted(() => ({
  fetchPublishedRestaurantBySlug: vi.fn(),
  fetchPublishedRestaurantCatalog: vi.fn(),
  isPublicCatalogConfigured: vi.fn(),
}));

vi.mock("@/lib/supabase-public", () => ({
  fetchPublishedRestaurantBySlug: mocks.fetchPublishedRestaurantBySlug,
  fetchPublishedRestaurantCatalog: mocks.fetchPublishedRestaurantCatalog,
  isPublicCatalogConfigured: mocks.isPublicCatalogConfigured,
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    className,
  }: {
    to: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

const restaurantId = "10000000-0000-4000-8000-000000000001";
const categoryId = "20000000-0000-4000-8000-000000000001";

const restaurant: PublicRestaurantRecord = {
  id: restaurantId,
  slug: "demo-restaurant",
  name_ar: "مطعم تجريبي",
  name_en: "Demo Restaurant",
  description_ar: "",
  description_en: "",
  currency_code: "ILS",
  is_published: true,
};

function makeMenuItem(index: number): PublicMenuItem {
  return {
    id: "30000000-0000-4000-8000-" + String(index + 1).padStart(12, "0"),
    restaurant_id: restaurantId,
    category_id: categoryId,
    name_ar: "صنف " + String(index + 1),
    name_en: "Item " + String(index + 1),
    description_ar: "",
    description_en: "",
    price: "5.00",
    is_available: true,
    sort_order: index,
    is_published: true,
    modifier_groups: [],
  };
}

function makeCatalog(start: number, count: number): PublicRestaurantCatalog {
  return {
    currency: { code: "ILS", minor_units: 2 },
    branches: [],
    categories: [
      {
        id: categoryId,
        restaurant_id: restaurantId,
        name_ar: "الأطباق",
        name_en: "Meals",
        sort_order: 0,
        is_published: true,
      },
    ],
    menuItems: Array.from({ length: count }, (_, index) => makeMenuItem(start + index)),
  };
}

function renderDetail() {
  return render(
    <LocaleProvider>
      <PublicRestaurantDetail slug="demo-restaurant" />
    </LocaleProvider>,
  );
}

beforeEach(() => {
  mocks.isPublicCatalogConfigured.mockReturnValue(true);
  mocks.fetchPublishedRestaurantBySlug.mockReset().mockResolvedValue(restaurant);
  mocks.fetchPublishedRestaurantCatalog.mockReset();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("PublicRestaurantDetail menu pagination", () => {
  it("loads further menu pages without replacing the first page", async () => {
    mocks.fetchPublishedRestaurantCatalog
      .mockResolvedValueOnce(makeCatalog(0, 200))
      .mockResolvedValueOnce(makeCatalog(200, 1));

    renderDetail();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "صنف 200" })).toBeInTheDocument();
    });

    const loadMore = screen.getByRole("button", { name: "عرض المزيد" });
    fireEvent.click(loadMore);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "صنف 201" })).toBeInTheDocument();
    });

    expect(screen.getByRole("heading", { name: "صنف 1" })).toBeInTheDocument();
    expect(mocks.fetchPublishedRestaurantCatalog).toHaveBeenNthCalledWith(
      1,
      restaurantId,
      "ILS",
      expect.objectContaining({ page: 0, pageSize: 200, signal: expect.any(AbortSignal) }),
    );
    expect(mocks.fetchPublishedRestaurantCatalog).toHaveBeenNthCalledWith(
      2,
      restaurantId,
      "ILS",
      expect.objectContaining({ page: 1, pageSize: 200, signal: expect.any(AbortSignal) }),
    );
    expect(screen.queryByRole("button", { name: "عرض المزيد" })).not.toBeInTheDocument();
  });

  it("does not show pagination when the first page is shorter than the page size", async () => {
    mocks.fetchPublishedRestaurantCatalog.mockResolvedValueOnce(makeCatalog(0, 1));

    renderDetail();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "صنف 1" })).toBeInTheDocument();
    });

    expect(screen.queryByRole("button", { name: "عرض المزيد" })).not.toBeInTheDocument();
  });

  it("keeps the loaded menu visible and offers another attempt after a later page fails", async () => {
    mocks.fetchPublishedRestaurantCatalog
      .mockResolvedValueOnce(makeCatalog(0, 200))
      .mockRejectedValueOnce(new Error("temporary network error"))
      .mockResolvedValueOnce(makeCatalog(200, 1));

    renderDetail();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "صنف 200" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "عرض المزيد" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("تعذر تحميل الكتالوج");
    });

    expect(screen.getByRole("heading", { name: "صنف 1" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "عرض المزيد" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "صنف 201" })).toBeInTheDocument();
    });
  });
});
