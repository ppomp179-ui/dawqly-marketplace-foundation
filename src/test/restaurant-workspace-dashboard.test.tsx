import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RestaurantWorkspaceDashboard } from "@/components/restaurant/restaurant-workspace-dashboard";
import { AuthProvider } from "@/contexts/auth-context";
import { LocaleProvider } from "@/contexts/locale-context";

describe("restaurant workspace feature gate", () => {
  it("keeps restaurant operations closed while customer authentication is disabled", () => {
    render(
      <LocaleProvider>
        <AuthProvider>
          <RestaurantWorkspaceDashboard />
        </AuthProvider>
      </LocaleProvider>,
    );

    expect(screen.getByText("بوابة المطعم")).toBeInTheDocument();
    expect(screen.getByText(/تسجيل الدخول غير مفعّل/)).toBeInTheDocument();
    expect(screen.queryByText("جارٍ تحميل المطاعم والصلاحيات...")).not.toBeInTheDocument();
  });
});
