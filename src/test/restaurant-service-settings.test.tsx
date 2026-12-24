import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RestaurantServiceSettings } from "@/components/restaurant/restaurant-service-settings";
import { AuthProvider } from "@/contexts/auth-context";
import { LocaleProvider } from "@/contexts/locale-context";
import type { WorkspaceRestaurant } from "@/lib/restaurant-workspace";

const restaurant: WorkspaceRestaurant = {
  id: "a1000000-0000-4000-8000-000000000002",
  slug: "sample",
  name_ar: "مطعم تجريبي",
  name_en: "Sample Restaurant",
  description_ar: "",
  description_en: "",
  cover_image_path: null,
  currency_code: "ILS",
  currency_minor_units: 2,
  is_published: false,
  role: "editor",
  branches: [
    {
      id: "a1000000-0000-4000-8000-000000000005",
      restaurant_id: "a1000000-0000-4000-8000-000000000002",
      name_ar: "الفرع الرئيسي",
      name_en: "Main branch",
      public_address_ar: "",
      public_address_en: "",
      timezone: "Asia/Gaza",
      service_area: null,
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

function renderSettings(role: WorkspaceRestaurant["role"]) {
  return render(
    <LocaleProvider>
      <AuthProvider>
        <RestaurantServiceSettings
          restaurant={{ ...restaurant, role }}
          onRefresh={vi.fn().mockResolvedValue(undefined)}
        />
      </AuthProvider>
    </LocaleProvider>,
  );
}

describe("restaurant service settings role access", () => {
  it("keeps schedules and delivery zone forms read-only for editors", () => {
    renderSettings("editor");

    expect(screen.getByText(/يمكن للمالك والمدير فقط/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "إضافة فترة عمل" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "إضافة منطقة" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("يفتح الساعة")).not.toBeInTheDocument();
  });

  it("shows business-hour and delivery-zone management to owners", () => {
    renderSettings("owner");

    expect(screen.getByRole("button", { name: "إضافة فترة عمل" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "إضافة منطقة" })).toBeInTheDocument();
    expect(screen.getByLabelText("يفتح الساعة")).toBeInTheDocument();
    expect(screen.getByLabelText(/رسوم التوصيل/)).toBeInTheDocument();
  });

  it("shows business-hour and delivery-zone management to managers", () => {
    renderSettings("manager");

    expect(screen.getByRole("button", { name: "إضافة فترة عمل" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "إضافة منطقة" })).toBeInTheDocument();
  });
});
