import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchRestaurantOrderAuditEvents: vi.fn(),
  useAuth: vi.fn(),
  useLocale: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({ useAuth: mocks.useAuth }));
vi.mock("@/contexts/locale-context", () => ({ useLocale: mocks.useLocale }));
vi.mock("@/lib/restaurant-order-audit", () => ({
  fetchRestaurantOrderAuditEvents: mocks.fetchRestaurantOrderAuditEvents,
}));

import { RestaurantOrderAuditLog } from "@/components/restaurant/restaurant-order-audit-log";
import type { WorkspaceRestaurant } from "@/lib/restaurant-workspace";

const USER_ID = "a9100000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "a9100000-0000-4000-8000-000000000002";
const ORDER_ID = "a9100000-0000-4000-8000-000000000003";
const ACTOR_ID = "a9100000-0000-4000-8000-000000000004";

const RESTAURANT: WorkspaceRestaurant = {
  id: RESTAURANT_ID,
  slug: "audit-demo",
  name_ar: "مطعم تجريبي",
  name_en: "Audit Demo",
  description_ar: "",
  description_en: "",
  cover_image_path: null,
  currency_code: "ILS",
  currency_minor_units: 2,
  is_published: true,
  role: "owner",
  branches: [],
  businessHours: [],
  deliveryZones: [],
  categories: [],
  ingredients: [],
  menuItems: [],
};

const EVENT = {
  id: "9007199254740999",
  restaurant_id: RESTAURANT_ID,
  actor_user_id: ACTOR_ID,
  entity_id: ORDER_ID,
  previous_status: "ready" as const,
  new_status: "out_for_delivery" as const,
  actor_role: "authenticated",
  occurred_at: "2026-12-20T19:30:00.000Z",
};

function renderLog() {
  return render(<RestaurantOrderAuditLog restaurant={RESTAURANT} />);
}

describe("RestaurantOrderAuditLog", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  beforeEach(() => {
    mocks.useLocale.mockReturnValue({ locale: "en" });
    mocks.useAuth.mockReturnValue({
      status: "signed-in",
      user: { id: USER_ID, email: "owner@example.test" },
      authConfig: {
        url: "https://example.supabase.co",
        publishableKey: "sb_publishable_test_key",
      },
      accessToken: "signed-in-access-token",
    });
    mocks.fetchRestaurantOrderAuditEvents.mockReset().mockResolvedValue([EVENT]);
  });

  it("renders the order, previous/next status, actor and timestamp", async () => {
    renderLog();

    expect(await screen.findByText("Order status audit history")).toBeInTheDocument();
    expect(await screen.findByText("Ready")).toBeInTheDocument();
    expect(await screen.findByText("Out for delivery")).toBeInTheDocument();
    expect(screen.getByText(`#${ORDER_ID.slice(0, 8).toUpperCase()}`)).toBeInTheDocument();
    expect(screen.getByText(ACTOR_ID.slice(0, 8).toUpperCase())).toBeInTheDocument();
    expect(mocks.fetchRestaurantOrderAuditEvents).toHaveBeenCalledWith(
      {
        url: "https://example.supabase.co",
        publishableKey: "sb_publishable_test_key",
        accessToken: "signed-in-access-token",
        userId: USER_ID,
      },
      RESTAURANT_ID,
      expect.objectContaining({ limit: 50, signal: expect.any(AbortSignal) }),
    );
  });

  it("uses Arabic status labels when the active locale is Arabic", async () => {
    mocks.useLocale.mockReturnValue({ locale: "ar" });
    renderLog();

    expect(await screen.findByText("سجل تغييرات حالة الطلبات")).toBeInTheDocument();
    expect(await screen.findByText("جاهز")).toBeInTheDocument();
    expect(await screen.findByText("خرج للتوصيل")).toBeInTheDocument();
    expect(screen.getByText("المنفّذ:")).toBeInTheDocument();
  });

  it("shows an explicit empty state when there are no events", async () => {
    mocks.fetchRestaurantOrderAuditEvents.mockResolvedValueOnce([]);
    renderLog();
    expect(
      await screen.findByText("No order status changes have been recorded yet."),
    ).toBeInTheDocument();
  });

  it("shows a permission/network error without rendering stale events", async () => {
    mocks.fetchRestaurantOrderAuditEvents.mockRejectedValueOnce(new Error("forbidden"));
    renderLog();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load audit history. Check the connection and permissions.",
    );
    expect(screen.queryByText("Out for delivery")).not.toBeInTheDocument();
  });

  it("refreshes the audit history on demand", async () => {
    renderLog();
    expect(await screen.findByText("Out for delivery")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Refresh history" }));
    await waitFor(() => expect(mocks.fetchRestaurantOrderAuditEvents).toHaveBeenCalledTimes(2));
  });
});
