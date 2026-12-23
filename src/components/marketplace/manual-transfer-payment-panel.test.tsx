import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useLocale: vi.fn(),
  fetchCustomerTransferOrderDetails: vi.fn(),
  fetchCustomerPaymentMethod: vi.fn(),
  fetchCustomerPaymentSubmissions: vi.fn(),
  createPaymentSubmission: vi.fn(),
  uploadPaymentEvidence: vi.fn(),
}));

vi.mock("@/contexts/locale-context", () => ({ useLocale: mocks.useLocale }));
vi.mock("@/lib/manual-transfer-payments", () => ({
  fetchCustomerPaymentMethod: mocks.fetchCustomerPaymentMethod,
  fetchCustomerTransferOrderDetails: mocks.fetchCustomerTransferOrderDetails,
  fetchCustomerPaymentSubmissions: mocks.fetchCustomerPaymentSubmissions,
  createPaymentSubmission: mocks.createPaymentSubmission,
  uploadPaymentEvidence: mocks.uploadPaymentEvidence,
}));
vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    variant: _variant,
    ...props
  }: {
    children: ReactNode;
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    variant?: string;
    onClick?: () => void;
    className?: string;
  }) => <button {...props}>{children}</button>,
}));

import { ManualTransferPaymentConfirmation } from "@/components/marketplace/manual-transfer-payment-panel";
import type {
  ManualTransferConfig,
  PaymentSubmission,
  RestaurantPaymentMethod,
} from "@/lib/manual-transfer-payments";

const USER_ID = "a1000000-0000-4000-8000-000000000002";
const RESTAURANT_ID = "a2000000-0000-4000-8000-000000000001";
const ORDER_ID = "a3000000-0000-4000-8000-000000000001";
const METHOD_ID = "a4000000-0000-4000-8000-000000000001";

const config: ManualTransferConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test",
  accessToken:
    "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhMTAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDAyIn0.signature",
  userId: USER_ID,
};

const paymentMethod: RestaurantPaymentMethod = {
  id: METHOD_ID,
  restaurant_id: RESTAURANT_ID,
  branch_id: null,
  method_type: "bank_transfer",
  provider_name: "Test Bank",
  display_label: "Restaurant account",
  account_holder_name: "Test Restaurant",
  account_identifier: "PS00TEST0000000000000000000000",
  currency_code: "ILS",
  instructions_ar: "حوّل المبلغ كما هو.",
  instructions_en: "Transfer the exact amount.",
  is_active: true,
  is_verified: true,
};

const baseSubmission: PaymentSubmission = {
  id: "a5000000-0000-4000-8000-000000000001",
  order_id: ORDER_ID,
  restaurant_id: RESTAURANT_ID,
  customer_id: USER_ID,
  payment_method_id: METHOD_ID,
  transfer_reference: "CUSTOMER-REF-001",
  payer_name: "Test Customer",
  transferred_at: "2026-12-23T10:00:00.000Z",
  proof_path: null,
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
  mocks.useLocale.mockReturnValue({ locale: "en" });
  mocks.fetchCustomerTransferOrderDetails.mockReset().mockResolvedValue({
    id: ORDER_ID,
    restaurant_id: RESTAURANT_ID,
    payment_method_id: METHOD_ID,
    total: "45.00",
    currency_code: "ILS",
    status: "pending",
  });
  mocks.fetchCustomerPaymentMethod.mockReset().mockResolvedValue(paymentMethod);
  mocks.fetchCustomerPaymentSubmissions.mockReset().mockResolvedValue([baseSubmission]);
  mocks.createPaymentSubmission.mockReset();
  mocks.uploadPaymentEvidence.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderConfirmation() {
  return render(
    <ManualTransferPaymentConfirmation
      config={config}
      orderId={ORDER_ID}
      paymentMethod={paymentMethod}
      currencyMinorUnits={2}
    />,
  );
}

describe("ManualTransferPaymentConfirmation", () => {
  it("restores a submitted transfer after a customer refresh and hides the duplicate submission form", async () => {
    renderConfirmation();

    expect(await screen.findByText("Transfer evidence is under review")).toBeInTheDocument();
    expect(
      screen.getByText(/match the reference and amount against its bank or wallet statement/i),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Transfer transaction reference")).not.toBeInTheDocument();
    expect(mocks.fetchCustomerPaymentSubmissions).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER_ID }),
      expect.objectContaining({ orderId: ORDER_ID, limit: 5 }),
    );
    expect(mocks.fetchCustomerPaymentMethod).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER_ID }),
      RESTAURANT_ID,
      METHOD_ID,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("offers a new attempt only after the previous transfer attempt was rejected", async () => {
    mocks.fetchCustomerPaymentSubmissions.mockResolvedValue([
      {
        ...baseSubmission,
        status: "rejected",
        review_note: "No matching credit in the account statement.",
        reviewed_at: "2026-12-23T11:00:00.000Z",
      },
    ]);

    renderConfirmation();

    expect(await screen.findByText("Transfer evidence rejected")).toBeInTheDocument();
    expect(screen.queryByLabelText("Transfer transaction reference")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Submit a new transfer attempt" }));

    expect(screen.getByLabelText("Transfer transaction reference")).toBeInTheDocument();
    expect(screen.getByLabelText("Name of the person who made the transfer")).toBeInTheDocument();
  });

  it("hides a transfer destination after the restaurant deactivates it", async () => {
    mocks.fetchCustomerPaymentSubmissions.mockResolvedValue([]);
    mocks.fetchCustomerPaymentMethod.mockResolvedValue({
      ...paymentMethod,
      is_active: false,
    });

    renderConfirmation();

    expect(
      await screen.findByText(/deactivated or is no longer verified\. Do not send funds/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(paymentMethod.account_identifier)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Transfer transaction reference")).not.toBeInTheDocument();
  });

  it("rechecks the destination before uploading evidence or submitting a transfer", async () => {
    mocks.fetchCustomerPaymentSubmissions.mockResolvedValue([]);
    mocks.fetchCustomerPaymentMethod
      .mockResolvedValueOnce(paymentMethod)
      .mockResolvedValueOnce({ ...paymentMethod, is_active: false });

    renderConfirmation();

    fireEvent.change(await screen.findByLabelText("Transfer transaction reference"), {
      target: { value: "BANK-REF-001" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send transfer details to restaurant" }));

    expect(
      await screen.findByText(/deactivated or is no longer verified\. Do not send funds/i),
    ).toBeInTheDocument();
    expect(mocks.uploadPaymentEvidence).not.toHaveBeenCalled();
    expect(mocks.createPaymentSubmission).not.toHaveBeenCalled();
  });
});
