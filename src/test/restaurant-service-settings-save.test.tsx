import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  createWorkspaceBusinessHour: vi.fn(),
  createWorkspaceDeliveryZone: vi.fn(),
  updateWorkspaceBusinessHour: vi.fn(),
  updateWorkspaceDeliveryZone: vi.fn(),
  deleteWorkspaceBusinessHour: vi.fn(),
  deleteWorkspaceDeliveryZone: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("@/lib/restaurant-workspace", () => ({
  createWorkspaceBusinessHour: mocks.createWorkspaceBusinessHour,
  createWorkspaceDeliveryZone: mocks.createWorkspaceDeliveryZone,
  updateWorkspaceBusinessHour: mocks.updateWorkspaceBusinessHour,
  updateWorkspaceDeliveryZone: mocks.updateWorkspaceDeliveryZone,
  deleteWorkspaceBusinessHour: mocks.deleteWorkspaceBusinessHour,
  deleteWorkspaceDeliveryZone: mocks.deleteWorkspaceDeliveryZone,
}));

import { LocaleProvider } from "@/contexts/locale-context";
import { RestaurantServiceSettings } from "@/components/restaurant/restaurant-service-settings";
import type { WorkspaceRestaurant } from "@/lib/restaurant-workspace";

const USER_ID = "a1000000-0000-4000-8000-000000000001";
const RESTAURANT_ID = "a1000000-0000-4000-8000-000000000002";
const BRANCH_ID = "a1000000-0000-4000-8000-000000000005";
const CONFIG = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test",
  accessToken: "signed-in-token",
  userId: USER_ID,
};

const restaurant: WorkspaceRestaurant = {
  id: RESTAURANT_ID,
  slug: "gaza-kitchen",
  name_ar: "مطبخ غزة",
  name_en: "Gaza Kitchen",
  description_ar: "",
  description_en: "",
  cover_image_path: null,
  currency_code: "ILS",
  currency_minor_units: 2,
  is_published: false,
  role: "owner",
  branches: [
    {
      id: BRANCH_ID,
      restaurant_id: RESTAURANT_ID,
      name_ar: "الفرع الرئيسي",
      name_en: "Main branch",
      public_address_ar: "",
      public_address_en: "",
      timezone: "Asia/Gaza",
      service_area: "gaza",
      is_published: false,
      accepts_dine_in: true,
    },
  ],
  businessHours: [],
  deliveryZones: [],
  categories: [],
  ingredients: [],
  menuItems: [],
};

function renderSettings(onRefresh = vi.fn().mockResolvedValue(undefined)) {
  const view = render(
    <LocaleProvider>
      <RestaurantServiceSettings restaurant={restaurant} onRefresh={onRefresh} />
    </LocaleProvider>,
  );
  return { ...view, onRefresh };
}

describe("RestaurantServiceSettings save flows", () => {
  beforeEach(() => {
    mocks.useAuth.mockReturnValue({
      user: { id: USER_ID },
      authConfig: { url: CONFIG.url, publishableKey: CONFIG.publishableKey },
      accessToken: CONFIG.accessToken,
    });
    mocks.createWorkspaceBusinessHour.mockReset().mockResolvedValue(undefined);
    mocks.createWorkspaceDeliveryZone.mockReset().mockResolvedValue(undefined);
    mocks.updateWorkspaceBusinessHour.mockReset().mockResolvedValue(undefined);
    mocks.updateWorkspaceDeliveryZone.mockReset().mockResolvedValue(undefined);
    mocks.deleteWorkspaceBusinessHour.mockReset().mockResolvedValue(undefined);
    mocks.deleteWorkspaceDeliveryZone.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("creates a business-hours period and refreshes the restaurant workspace", async () => {
    const { onRefresh } = renderSettings();

    fireEvent.change(screen.getAllByLabelText("الفرع")[0]!, { target: { value: BRANCH_ID } });
    fireEvent.change(screen.getByLabelText("اليوم"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("يفتح الساعة"), { target: { value: "08:30" } });
    fireEvent.change(screen.getByLabelText("يغلق الساعة"), { target: { value: "22:15" } });

    fireEvent.click(screen.getByRole("button", { name: "حفظ أوقات العمل" }));

    await waitFor(() => {
      expect(mocks.createWorkspaceBusinessHour).toHaveBeenCalledWith(CONFIG, RESTAURANT_ID, {
        branch_id: BRANCH_ID,
        weekday: 4,
        opens_at: "08:30",
        closes_at: "22:15",
        closes_next_day: false,
        is_published: false,
      });
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ الإعدادات.");
  });

  it("creates a delivery zone using the restaurant currency precision and refreshes the workspace", async () => {
    const { onRefresh } = renderSettings();

    fireEvent.change(screen.getByLabelText("اسم المنطقة بالعربية"), {
      target: { value: "النصيرات" },
    });
    fireEvent.change(screen.getByLabelText("اسم المنطقة بالإنجليزية"), {
      target: { value: "Nuseirat" },
    });
    fireEvent.change(screen.getByLabelText(/رسوم التوصيل/), {
      target: { value: "4.50" },
    });
    fireEvent.change(screen.getByLabelText(/الحد الأدنى للطلب/), {
      target: { value: "20.00" },
    });

    fireEvent.click(screen.getByRole("button", { name: "حفظ المنطقة" }));

    await waitFor(() => {
      expect(mocks.createWorkspaceDeliveryZone).toHaveBeenCalledWith(
        CONFIG,
        RESTAURANT_ID,
        2,
        {
          branch_id: BRANCH_ID,
          name_ar: "النصيرات",
          name_en: "Nuseirat",
          delivery_fee: "4.50",
          minimum_order: "20.00",
          is_published: false,
        },
      );
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent("تم حفظ الإعدادات.");
  });

  it("shows a safe error and does not refresh if saving a delivery zone fails", async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    mocks.createWorkspaceDeliveryZone.mockRejectedValue(new Error("raw database error"));
    renderSettings(onRefresh);

    fireEvent.change(screen.getByLabelText("اسم المنطقة بالعربية"), {
      target: { value: "النصيرات" },
    });
    fireEvent.change(screen.getByLabelText("اسم المنطقة بالإنجليزية"), {
      target: { value: "Nuseirat" },
    });
    fireEvent.click(screen.getByRole("button", { name: "حفظ المنطقة" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "تعذر حفظ الإعدادات. تحقق من صلاحيات الحساب والبيانات.",
    );
    expect(screen.queryByText("raw database error")).not.toBeInTheDocument();
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
