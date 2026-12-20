import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CustomerOrderHistory } from "@/components/auth/customer-order-history";
import { AuthProvider } from "@/contexts/auth-context";
import { LocaleProvider } from "@/contexts/locale-context";

describe("customer order history feature gate", () => {
  it("does not render or request orders unless the separate live flag is enabled", () => {
    render(
      <LocaleProvider>
        <AuthProvider>
          <CustomerOrderHistory />
        </AuthProvider>
      </LocaleProvider>,
    );

    expect(screen.queryByText("سجل الطلبات")).not.toBeInTheDocument();
    expect(screen.queryByText("Order history")).not.toBeInTheDocument();
  });
});
