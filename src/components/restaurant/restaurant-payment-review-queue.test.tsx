import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useLocale: vi.fn(),
  fetchRestaurantPaymentSubmissions: vi.fn(),
  createPaymentEvidenceSignedUrl: vi.fn(),
  reviewPaymentSubmission: vi.fn(),
}));

vi.mock("@/contexts/auth-context", () => ({ useAuth: mocks.useAuth }));
vi.mock("@/contexts/locale-context", () => ({ useLocale: mocks.useLocale }));
vi.mock("@/lib/manual-transfer-payments", () => ({
  fetchRestaurantPaymentSubmissions: mocks.fetchRestaurantPaymentSubmissions,
  createPaymentEvidenceSignedUrl: mocks.createPaymentEvidenceSignedUrl,
  reviewPaymentSubmission: mocks.reviewPaymentSubmission,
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

import { RestaurantPaymentReviewQueue } from "@/components/restaurant/restaurant-payment-review-queue";
import type { PaymentSubmission } from "@/lib/manual-transfer-payments";
import type { WorkspaceRestaurant } from "@/lib/restaurant-workspace";

const userId = "a1000000-0000-4000-8000-000000000003";
const restaurantId = "a2000000-0000-4000-8000-000000000001";
const orderId = "a3000000-0000-4000-8000-000000000001";
const submissionId = "a4000000-0000-4000-8000-000000000001";
const methodId = "a5000000-0000-4000-8000-000000000001";

const restaurant = {
  id: restaurantId,
  slug: "test-restaurant",
  name_ar: "مطعم تجريبي",
  name_en: "Test Restaurant",
  description_ar: "",
  description_en: "",
  currency_code: "ILS",
  cover_image_path: null,
  currency_minor_units: 2,
  is_published: true,
  role: "owner",
  branches: [],
  businessHours: [],
  deliveryZones: [],
  categories: [],
  ingredients: [],
  menuItems: [],
} as WorkspaceRestaurant;

const submission: PaymentSubmission = {
  id: submissionId,
  order_id: orderId,
  restaurant_id: restaurantId,
  customer_id: userId,
  payment_method_id: methodId,
  transfer_reference: "CUSTOMER-REF-001",
  payer_name: "Test Customer",
  transferred_at: "2026-12-23T10:00:00.000Z",
  proof_path: `${restaurantId}/${orderId}/${userId}/receipt.jpg`,
  expected_amount: "45.00",
  currency_code: "ILS",
  status: "submitted",
  review_note: "",
  verified_reference: null,
  verified_amount: null,
  verified_currency_code: null,
  reviewed_at: null,
  created_at: "2026-12-23T10:01:00.000Z",
  updated_at: "2026-12-23T10:01:00.000Z",
};

beforeEach(() => {
  mocks.useAuth.mockReturnValue({
    status: "signed-in",
    user: { id: userId },
    authConfig: { url: "https://example.supabase.co", publishableKey: "sb_publishable_test" },
    accessToken: "a".repeat(64),
  });
  mocks.useLocale.mockReturnValue({ locale: "en" });
  mocks.fetchRestaurantPaymentSubmissions.mockReset().mockResolvedValue([submission]);
  mocks.createPaymentEvidenceSignedUrl
    .mockReset()
    .mockResolvedValue(
      "https://example.supabase.co/storage/v1/object/sign/private-proof?token=test",
    );
  mocks.reviewPaymentSubmission.mockReset().mockResolvedValue({
    ...submission,
    status: "verified",
    verified_reference: "BANK-STATEMENT-001",
    verified_amount: "45.00",
    verified_currency_code: "ILS",
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("RestaurantPaymentReviewQueue", () => {
  it("requires the owner to enter the actual bank statement amount and reference before verification", async () => {
    render(<RestaurantPaymentReviewQueue restaurant={restaurant} />);

    expect(await screen.findByText("CUSTOMER-REF-001")).toBeInTheDocument();
    expect(screen.getByText(/45\.00/)).toBeInTheDocument();

    const reference = screen.getByLabelText("Reference shown in your bank or wallet statement");
    const receivedAmount = screen.getByLabelText("Amount actually credited to your account");
    fireEvent.change(reference, { target: { value: "BANK-STATEMENT-001" } });
    fireEvent.change(receivedAmount, { target: { value: "45.00" } });
    fireEvent.click(screen.getByRole("button", { name: "Match transfer and verify" }));

    await waitFor(() => expect(mocks.reviewPaymentSubmission).toHaveBeenCalledTimes(1));
    expect(mocks.reviewPaymentSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://example.supabase.co",
        userId,
      }),
      restaurantId,
      submissionId,
      {
        status: "verified",
        verifiedReference: "BANK-STATEMENT-001",
        verifiedAmount: "45.00",
        verifiedCurrencyCode: "ILS",
      },
    );
    expect(
      await screen.findByText("Transfer verified after matching the account statement."),
    ).toBeInTheDocument();
  });

  it("does not allow a restaurant editor to load or review transfer submissions", async () => {
    render(<RestaurantPaymentReviewQueue restaurant={{ ...restaurant, role: "editor" }} />);

    expect(
      await screen.findByText("Transfer review requires a restaurant owner or manager account."),
    ).toBeInTheDocument();
    expect(mocks.fetchRestaurantPaymentSubmissions).not.toHaveBeenCalled();
    expect(mocks.reviewPaymentSubmission).not.toHaveBeenCalled();
  });

  it("creates a short-lived signed URL for the private customer receipt", async () => {
    render(<RestaurantPaymentReviewQueue restaurant={restaurant} />);

    expect(await screen.findByText("CUSTOMER-REF-001")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View private receipt" }));
    await waitFor(() =>
      expect(mocks.createPaymentEvidenceSignedUrl).toHaveBeenCalledWith(
        expect.objectContaining({ userId }),
        `${restaurantId}/${orderId}/${userId}/receipt.jpg`,
        300,
      ),
    );
  });
});
