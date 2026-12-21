import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchPlatformAdminRestaurants: vi.fn(),
  isCurrentUserPlatformAdmin: vi.fn(),
  setPlatformRestaurantPublication: vi.fn(),
  useAuth: vi.fn(),
  useLocale: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({ useAuth: mocks.useAuth }));
vi.mock("@/contexts/locale-context", () => ({ useLocale: mocks.useLocale }));
vi.mock("@/lib/platform-admin", () => ({
  fetchPlatformAdminRestaurants: mocks.fetchPlatformAdminRestaurants,
  isCurrentUserPlatformAdmin: mocks.isCurrentUserPlatformAdmin,
  setPlatformRestaurantPublication: mocks.setPlatformRestaurantPublication,
}));

import { PlatformAdminDashboard } from "@/components/admin/platform-admin-dashboard";

const USER_ID = "a1100000-0000-4000-8000-000000000001";
const COMPLETE_ID = "a1200000-0000-4000-8000-000000000001";
const INCOMPLETE_ID = "a1200000-0000-4000-8000-000000000002";

const RESTAURANTS = [
  {
    id: COMPLETE_ID,
    slug: "ready-restaurant",
    name_ar: "مطعم جاهز",
    name_en: "Ready Restaurant",
    currency_code: "ILS",
    is_published: false,
    created_at: "2026-12-20T10:00:00Z",
    updated_at: "2026-12-20T10:00:00Z",
    published_branch_count: 1,
    published_category_count: 2,
    publishable_menu_item_count: 4,
    can_publish: true,
  },
  {
    id: INCOMPLETE_ID,
    slug: "incomplete-restaurant",
    name_ar: "مطعم غير مكتمل",
    name_en: "Incomplete Restaurant",
    currency_code: "ILS",
    is_published: false,
    created_at: "2026-12-19T10:00:00Z",
    updated_at: "2026-12-19T10:00:00Z",
    published_branch_count: 0,
    published_category_count: 0,
    publishable_menu_item_count: 0,
    can_publish: false,
  },
];

describe("PlatformAdminDashboard publication readiness", () => {
  beforeEach(() => {
    mocks.useLocale.mockReturnValue({ locale: "en" });
    mocks.useAuth.mockReturnValue({
      status: "signed-in",
      user: { id: USER_ID, email: "admin@example.test", is_anonymous: false },
      authConfig: {
        url: "https://example.supabase.co",
        publishableKey: "sb_publishable_test_key",
      },
      accessToken: "signed-in-access-token",
    });
    mocks.isCurrentUserPlatformAdmin.mockReset().mockResolvedValue(true);
    mocks.fetchPlatformAdminRestaurants.mockReset().mockResolvedValue(RESTAURANTS);
    mocks.setPlatformRestaurantPublication.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows database readiness counts and blocks publishing an incomplete restaurant", async () => {
    render(<PlatformAdminDashboard />);

    const readyCard = await screen.findByText("Ready Restaurant");
    const incompleteCard = await screen.findByText("Incomplete Restaurant");
    const readyContainer = readyCard.closest("[data-slot='card']") ?? readyCard.parentElement?.parentElement;
    const incompleteContainer =
      incompleteCard.closest("[data-slot='card']") ?? incompleteCard.parentElement?.parentElement;

    expect(await screen.findByText("Meets publication requirements")).toBeInTheDocument();
    expect(screen.getByText("Published branches: 1")).toBeInTheDocument();
    expect(screen.getByText("Published categories: 2")).toBeInTheDocument();
    expect(screen.getByText("Published available meals: 4")).toBeInTheDocument();
    expect(screen.getByText("Not ready to publish. Complete the branch, category and meal setup first.")).toBeInTheDocument();
    expect(screen.getByText("Published branches: 0")).toBeInTheDocument();
    expect(screen.getByText("Published categories: 0")).toBeInTheDocument();
    expect(screen.getByText("Published available meals: 0")).toBeInTheDocument();

    const readyButton = within(readyContainer as HTMLElement).getByRole("button", {
      name: "Approve and publish",
    });
    const incompleteButton = within(incompleteContainer as HTMLElement).getByRole("button", {
      name: "Approve and publish",
    });
    expect(readyButton).toBeEnabled();
    expect(incompleteButton).toBeDisabled();
    expect(mocks.fetchPlatformAdminRestaurants).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER_ID }),
      expect.objectContaining({ limit: 51, offset: 0 }),
    );
  });

  it("keeps unpublish available for a published restaurant", async () => {
    mocks.fetchPlatformAdminRestaurants.mockResolvedValueOnce([
      { ...RESTAURANTS[1], is_published: true },
    ]);

    render(<PlatformAdminDashboard />);

    const cardTitle = await screen.findByText("Incomplete Restaurant");
    const card = cardTitle.closest("[data-slot='card']") ?? cardTitle.parentElement?.parentElement;
    expect(
      within(card as HTMLElement).getByRole("button", { name: "Unpublish" }),
    ).toBeEnabled();
  });
});
