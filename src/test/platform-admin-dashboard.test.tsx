import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchPlatformAdminOperationalOverview: vi.fn(),
  fetchPlatformAdminRestaurants: vi.fn(),
  fetchPlatformAdminUsers: vi.fn(),
  fetchPlatformRoleAudit: vi.fn(),
  isCurrentUserPlatformAdmin: vi.fn(),
  setPlatformAdminRole: vi.fn(),
  setPlatformRestaurantPublication: vi.fn(),
  useAuth: vi.fn(),
  useLocale: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({ useAuth: mocks.useAuth }));
vi.mock("@/contexts/locale-context", () => ({ useLocale: mocks.useLocale }));
vi.mock("@/lib/platform-admin", () => ({
  fetchPlatformAdminOperationalOverview: mocks.fetchPlatformAdminOperationalOverview,
  fetchPlatformAdminRestaurants: mocks.fetchPlatformAdminRestaurants,
  fetchPlatformAdminUsers: mocks.fetchPlatformAdminUsers,
  fetchPlatformRoleAudit: mocks.fetchPlatformRoleAudit,
  isCurrentUserPlatformAdmin: mocks.isCurrentUserPlatformAdmin,
  setPlatformAdminRole: mocks.setPlatformAdminRole,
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
    mocks.fetchPlatformAdminOperationalOverview.mockReset().mockResolvedValue({
      generated_at: "2026-12-22T10:00:00Z",
      registered_users: 12,
      guest_accounts: 3,
      platform_admins: 2,
      restaurants_total: 5,
      restaurants_published: 2,
      restaurants_unpublished: 3,
      restaurants_ready_to_publish: 1,
      orders_total: 40,
      orders_pending: 4,
      orders_in_progress: 6,
      orders_completed: 25,
      orders_cancelled: 5,
      orders_last_24h: 9,
      orders_delivery: 31,
      orders_dine_in: 7,
    });
    mocks.fetchPlatformAdminUsers.mockReset().mockResolvedValue([]);
    mocks.fetchPlatformRoleAudit.mockReset().mockResolvedValue([]);
    mocks.setPlatformAdminRole.mockReset().mockResolvedValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows database readiness counts and blocks publishing an incomplete restaurant", async () => {
    render(<PlatformAdminDashboard />);

    const readyCard = await screen.findByText("Ready Restaurant");
    const incompleteCard = await screen.findByText("Incomplete Restaurant");
    const readyContainer = readyCard.closest("div.rounded-xl.border");
    const incompleteContainer = incompleteCard.closest("div.rounded-xl.border");

    expect(await screen.findByText("Meets publication requirements")).toBeInTheDocument();
    expect(screen.getByText("Published branches: 1")).toBeInTheDocument();
    expect(screen.getByText("Published categories: 2")).toBeInTheDocument();
    expect(screen.getByText("Published available meals: 4")).toBeInTheDocument();
    expect(
      screen.getByText("Not ready to publish. Complete the branch, category and meal setup first."),
    ).toBeInTheDocument();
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


  it("publishes a complete restaurant and reloads its publication state", async () => {
    mocks.fetchPlatformAdminRestaurants
      .mockResolvedValueOnce(RESTAURANTS)
      .mockResolvedValueOnce([
        { ...RESTAURANTS[0], is_published: true },
        RESTAURANTS[1],
      ]);

    render(<PlatformAdminDashboard />);

    const readyTitle = await screen.findByText("Ready Restaurant");
    const readyCard = readyTitle.closest("div.rounded-xl.border");
    const publishButton = within(readyCard as HTMLElement).getByRole("button", {
      name: "Approve and publish",
    });

    fireEvent.click(publishButton);

    await waitFor(() =>
      expect(mocks.setPlatformRestaurantPublication).toHaveBeenCalledWith(
        expect.objectContaining({ userId: USER_ID }),
        COMPLETE_ID,
        true,
      ),
    );

    expect(await screen.findByText("Restaurant publication state updated.")).toBeInTheDocument();
    expect(mocks.fetchPlatformAdminRestaurants).toHaveBeenCalledTimes(2);

    const publishedTitle = await screen.findByText("Ready Restaurant");
    const publishedCard = publishedTitle.closest("div.rounded-xl.border");
    expect(
      within(publishedCard as HTMLElement).getByRole("button", { name: "Unpublish" }),
    ).toBeEnabled();
  });

  it("shows a safe publication error and keeps the restaurant unpublished when approval fails", async () => {
    mocks.setPlatformRestaurantPublication.mockRejectedValueOnce(new Error("publication rejected"));

    render(<PlatformAdminDashboard />);

    const readyTitle = await screen.findByText("Ready Restaurant");
    const readyCard = readyTitle.closest("div.rounded-xl.border");
    fireEvent.click(
      within(readyCard as HTMLElement).getByRole("button", { name: "Approve and publish" }),
    );

    expect(
      await screen.findByText(
        "The publication state was not changed. The restaurant may not meet the publication requirements.",
      ),
    ).toBeInTheDocument();
    expect(mocks.fetchPlatformAdminRestaurants).toHaveBeenCalledTimes(1);
    expect(
      within(readyCard as HTMLElement).getByRole("button", { name: "Approve and publish" }),
    ).toBeEnabled();
  });

  it("shows aggregate operational counters for platform administrators", async () => {
    render(<PlatformAdminDashboard />);

    expect(await screen.findByText("Operational reports")).toBeInTheDocument();
    expect(await screen.findByText("Registered accounts")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("Total orders")).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByText("Orders in last 24h")).toBeInTheDocument();
    expect(screen.getByText("9")).toBeInTheDocument();
    expect(mocks.fetchPlatformAdminOperationalOverview).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER_ID }),
    );
  });

  it("keeps unpublish available for a published restaurant", async () => {
    mocks.fetchPlatformAdminRestaurants.mockResolvedValueOnce([
      { ...RESTAURANTS[1], is_published: true },
    ]);

    render(<PlatformAdminDashboard />);

    const cardTitle = await screen.findByText("Incomplete Restaurant");
    const card = cardTitle.closest("div.rounded-xl.border");
    expect(within(card as HTMLElement).getByRole("button", { name: "Unpublish" })).toBeEnabled();
  });

  it("lists platform users and grants the admin role for an eligible account", async () => {
    const CUSTOMER_ID = "a2100000-0000-4000-8000-000000000003";
    const GUEST_ID = "a2100000-0000-4000-8000-000000000004";
    mocks.fetchPlatformAdminUsers.mockResolvedValueOnce([
      {
        user_id: USER_ID,
        email: "admin@example.test",
        display_name: "Admin",
        preferred_locale: "en",
        is_anonymous: false,
        is_platform_admin: true,
        created_at: "2026-12-20T10:00:00Z",
      },
      {
        user_id: CUSTOMER_ID,
        email: "customer@example.test",
        display_name: "Customer",
        preferred_locale: "ar",
        is_anonymous: false,
        is_platform_admin: false,
        created_at: "2026-12-21T10:00:00Z",
      },
      {
        user_id: GUEST_ID,
        email: "",
        display_name: "",
        preferred_locale: "ar",
        is_anonymous: true,
        is_platform_admin: false,
        created_at: "2026-12-22T10:00:00Z",
      },
    ]);

    render(<PlatformAdminDashboard />);

    const customerRow = (await screen.findByText("customer@example.test")).closest("li");
    const guestRow = screen.getByText("Guest account").closest("li");
    expect(customerRow).not.toBeNull();
    expect(guestRow).not.toBeNull();

    const grantButton = within(customerRow as HTMLElement).getByRole("button", {
      name: "Grant platform admin",
    });
    expect(grantButton).toBeEnabled();
    expect(
      within(guestRow as HTMLElement).getByRole("button", { name: "Grant platform admin" }),
    ).toBeDisabled();

    fireEvent.click(grantButton);
    await waitFor(() =>
      expect(mocks.setPlatformAdminRole).toHaveBeenCalledWith(
        expect.objectContaining({ userId: USER_ID }),
        CUSTOMER_ID,
        true,
      ),
    );
    expect(await screen.findByText("The user role was updated.")).toBeInTheDocument();
  });
});
