import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useLocale: vi.fn(),
  fetchPendingPaymentMethodVerifications: vi.fn(),
  verifyRestaurantPaymentMethodOwnership: vi.fn(),
}));

vi.mock("@/contexts/locale-context", () => ({ useLocale: mocks.useLocale }));
vi.mock("@/lib/manual-transfer-payments", () => ({
  fetchPendingPaymentMethodVerifications: mocks.fetchPendingPaymentMethodVerifications,
  verifyRestaurantPaymentMethodOwnership: mocks.verifyRestaurantPaymentMethodOwnership,
}));
vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    size: _size,
    variant: _variant,
    ...props
  }: {
    children: ReactNode;
    size?: string;
    variant?: string;
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    onClick?: () => void;
    className?: string;
  }) => <button {...props}>{children}</button>,
}));

import { PlatformAdminPaymentVerifications } from "@/components/admin/platform-admin-payment-verifications";
import type { ManualTransferConfig, RestaurantPaymentMethod } from "@/lib/manual-transfer-payments";

const userId = "a1000000-0000-4000-8000-000000000001";
const restaurantId = "a2000000-0000-4000-8000-000000000001";
const methodId = "a3000000-0000-4000-8000-000000000001";

const config: ManualTransferConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test",
  accessToken:
    "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhMTAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDAxIn0.signature",
  userId,
};

const method: RestaurantPaymentMethod = {
  id: methodId,
  restaurant_id: restaurantId,
  branch_id: null,
  method_type: "bank_transfer",
  provider_name: "Test Bank",
  display_label: "Restaurant operating account",
  account_holder_name: "Test Restaurant",
  account_identifier: "PS00TEST0000000000000000000000",
  currency_code: "ILS",
  instructions_ar: "",
  instructions_en: "",
  is_active: false,
  is_verified: false,
};

beforeEach(() => {
  mocks.useLocale.mockReturnValue({ locale: "en" });
  mocks.fetchPendingPaymentMethodVerifications.mockReset().mockResolvedValue([method]);
  mocks.verifyRestaurantPaymentMethodOwnership.mockReset().mockResolvedValue({
    ...method,
    is_verified: true,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PlatformAdminPaymentVerifications", () => {
  it("requires an explicit independent-ownership confirmation before calling the verifier", async () => {
    render(<PlatformAdminPaymentVerifications config={config} />);

    expect(await screen.findByText("Restaurant operating account")).toBeInTheDocument();
    const confirmation = screen.getByRole("checkbox", {
      name: /I independently verified that this account belongs to the stated restaurant/i,
    });
    const verify = screen.getByRole("button", { name: "Verify account ownership" });

    expect(confirmation).not.toBeChecked();
    expect(verify).toBeDisabled();
    expect(mocks.verifyRestaurantPaymentMethodOwnership).not.toHaveBeenCalled();

    fireEvent.click(confirmation);
    expect(verify).toBeEnabled();
    fireEvent.click(verify);

    await waitFor(() =>
      expect(mocks.verifyRestaurantPaymentMethodOwnership).toHaveBeenCalledWith(
        config,
        restaurantId,
        methodId,
      ),
    );
    expect(
      await screen.findByText(
        "Account ownership verified. The restaurant can now activate this destination.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Restaurant operating account")).not.toBeInTheDocument();
  });

  it("keeps a destination pending and reports a safe error when the API rejects verification", async () => {
    mocks.verifyRestaurantPaymentMethodOwnership.mockRejectedValueOnce(
      new Error("permission denied"),
    );
    render(<PlatformAdminPaymentVerifications config={config} />);

    fireEvent.click(
      await screen.findByRole("checkbox", {
        name: /I independently verified that this account belongs to the stated restaurant/i,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Verify account ownership" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The account could not be verified.",
    );
    expect(screen.getByText("Restaurant operating account")).toBeInTheDocument();
  });
});
