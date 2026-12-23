import { describe, expect, it, vi } from "vitest";

import {
  createPaymentEvidenceSignedUrl,
  createPaymentSubmission,
  createRestaurantPaymentMethod,
  fetchCustomerTransferOrderDetails,
  fetchCustomerPaymentSubmissions,
  fetchCustomerPaymentMethod,
  fetchPendingPaymentMethodVerifications,
  fetchRestaurantPaymentSubmissions,
  fetchVerifiedRestaurantPaymentMethods,
  isManualTransferPaymentsEnabled,
  reviewPaymentSubmission,
  updateRestaurantPaymentMethod,
  uploadPaymentEvidence,
  verifyRestaurantPaymentMethodOwnership,
  type ManualTransferConfig,
  type PaymentSubmission,
  type RestaurantPaymentMethod,
} from "@/lib/manual-transfer-payments";

const USER_ID = "e1000000-0000-4000-8000-000000000002";
const RESTAURANT_ID = "e2000000-0000-4000-8000-000000000001";
const BRANCH_ID = "e3000000-0000-4000-8000-000000000001";
const METHOD_ID = "e4500000-0000-4000-8000-000000000001";
const ORDER_ID = "e5000000-0000-4000-8000-000000000001";
const SUBMISSION_ID = "e6000000-0000-4000-8000-000000000001";
const PROOF_ID = "e8000000-0000-4000-8000-000000000001";
const ACCESS_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJlMTAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDIiLCJyb2xlIjoiYXV0aGVudGljYXRlZCJ9.signature";

const config: ManualTransferConfig = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test_key",
  accessToken: ACCESS_TOKEN,
  userId: USER_ID,
};

const method: RestaurantPaymentMethod = {
  id: METHOD_ID,
  restaurant_id: RESTAURANT_ID,
  branch_id: BRANCH_ID,
  method_type: "bank_transfer",
  provider_name: "Test Bank",
  display_label: "Main bank account",
  account_holder_name: "Test Restaurant",
  account_identifier: "PS00TEST0000000000000000000000",
  currency_code: "ILS",
  instructions_ar: "حوّل المبلغ كما هو.",
  instructions_en: "Transfer the exact amount.",
  is_active: true,
  is_verified: true,
  created_at: "2026-12-23T10:00:00.000Z",
  updated_at: "2026-12-23T10:00:00.000Z",
};

const submission: PaymentSubmission = {
  id: SUBMISSION_ID,
  order_id: ORDER_ID,
  restaurant_id: RESTAURANT_ID,
  customer_id: USER_ID,
  payment_method_id: METHOD_ID,
  transfer_reference: "BANK-REF-123",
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

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("manual bank and wallet transfer client", () => {
  it("keeps transfer payments disabled unless both live modes and public Supabase config are valid", () => {
    expect(isManualTransferPaymentsEnabled({})).toBe(false);
    expect(
      isManualTransferPaymentsEnabled({
        VITE_DAWQLY_MANUAL_TRANSFER_MODE: "true",
        VITE_DAWQLY_AUTH_MODE: "live",
        VITE_SUPABASE_URL: "https://example.supabase.co",
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      }),
    ).toBe(false);
    expect(
      isManualTransferPaymentsEnabled({
        VITE_DAWQLY_MANUAL_TRANSFER_MODE: "live",
        VITE_DAWQLY_AUTH_MODE: "live",
        VITE_SUPABASE_URL: "https://example.supabase.co",
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      }),
    ).toBe(true);
  });

  it("creates a destination inactive and without client-controlled verification fields", async () => {
    const responseMethod = { ...method, is_active: false, is_verified: false };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([responseMethod]));
    const result = await createRestaurantPaymentMethod(
      config,
      {
        restaurant_id: RESTAURANT_ID,
        branch_id: BRANCH_ID,
        method_type: "bank_transfer",
        provider_name: " Test Bank ",
        display_label: " Main account ",
        account_holder_name: " Test Restaurant ",
        account_identifier: " PS00TEST0000000000000000000000 ",
        currency_code: "ILS",
        instructions_ar: " تعليمات ",
        instructions_en: " Instructions ",
      },
      { fetcher },
    );

    expect(result.is_active).toBe(false);
    expect(result.is_verified).toBe(false);
    const [, options] = fetcher.mock.calls[0]!;
    const body = JSON.parse(String(options?.body));
    expect(body.is_active).toBe(false);
    expect(body.is_verified).toBeUndefined();
    expect(body.created_by).toBeUndefined();
    expect(body.verified_by).toBeUndefined();
  });

  it("loads only verified active destinations that match the selected branch and currency", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([method]));
    const result = await fetchVerifiedRestaurantPaymentMethods(
      config,
      RESTAURANT_ID,
      "ILS",
      BRANCH_ID,
      { fetcher },
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: METHOD_ID, is_verified: true, is_active: true });
    const [url] = fetcher.mock.calls[0]!;
    const requestUrl = new URL(String(url));
    expect(requestUrl.pathname).toBe("/rest/v1/restaurant_payment_methods");
    expect(requestUrl.searchParams.get("is_verified")).toBe("eq.true");
    expect(requestUrl.searchParams.get("is_active")).toBe("eq.true");
    expect(requestUrl.searchParams.get("currency_code")).toBe("eq.ILS");
    expect(requestUrl.searchParams.get("or")).toBe(
      "(branch_id.is.null,branch_id.eq." + BRANCH_ID + ")",
    );
  });

  it("restores only the payment destination attached to a customer-owned order", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([method]));
    const result = await fetchCustomerPaymentMethod(config, RESTAURANT_ID, METHOD_ID, {
      fetcher,
    });

    expect(result).toMatchObject({
      id: METHOD_ID,
      restaurant_id: RESTAURANT_ID,
      account_identifier: method.account_identifier,
    });
    const [url, options] = fetcher.mock.calls[0]!;
    const requestUrl = new URL(String(url));
    expect(requestUrl.pathname).toBe("/rest/v1/restaurant_payment_methods");
    expect(requestUrl.searchParams.get("id")).toBe("eq." + METHOD_ID);
    expect(requestUrl.searchParams.get("restaurant_id")).toBe("eq." + RESTAURANT_ID);
    expect(requestUrl.searchParams.get("limit")).toBe("1");
    expect(options?.headers).toMatchObject({
      apikey: config.publishableKey,
      Authorization: "Bearer " + config.accessToken,
    });
  });

  it("does not infer a payment destination when RLS does not return the stored order method", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([]));
    await expect(
      fetchCustomerPaymentMethod(config, RESTAURANT_ID, METHOD_ID, { fetcher }),
    ).resolves.toBeNull();
  });

  it("reads the final server-calculated order total for the current customer and payment method", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse([
        {
          id: ORDER_ID,
          restaurant_id: RESTAURANT_ID,
          payment_method_id: METHOD_ID,
          total: 45.25,
          currency_code: "ILS",
          status: "pending",
        },
      ]),
    );
    const result = await fetchCustomerTransferOrderDetails(config, ORDER_ID, METHOD_ID, {
      fetcher,
    });

    expect(result).toMatchObject({
      id: ORDER_ID,
      restaurant_id: RESTAURANT_ID,
      payment_method_id: METHOD_ID,
      total: "45.25",
      currency_code: "ILS",
      status: "pending",
    });
    const [url] = fetcher.mock.calls[0]!;
    const requestUrl = new URL(String(url));
    expect(requestUrl.pathname).toBe("/rest/v1/orders");
    expect(requestUrl.searchParams.get("id")).toBe("eq." + ORDER_ID);
    expect(requestUrl.searchParams.get("customer_id")).toBe("eq." + USER_ID);
    expect(requestUrl.searchParams.get("payment_method_id")).toBe("eq." + METHOD_ID);
  });

  it("rejects order details whose payment method does not match the selected destination", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse([
        {
          id: ORDER_ID,
          restaurant_id: RESTAURANT_ID,
          payment_method_id: "e4500000-0000-4000-8000-000000000099",
          total: "45.00",
          currency_code: "ILS",
          status: "pending",
        },
      ]),
    );
    await expect(
      fetchCustomerTransferOrderDetails(config, ORDER_ID, METHOD_ID, { fetcher }),
    ).rejects.toMatchObject({ code: "server" });
  });

  it("submits only customer-entered evidence and never sends expected amount or review status", async () => {
    const proofPath = RESTAURANT_ID + "/" + ORDER_ID + "/" + USER_ID + "/" + PROOF_ID + ".jpg";
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse([{ ...submission, proof_path: proofPath }]));
    const result = await createPaymentSubmission(
      config,
      {
        orderId: ORDER_ID,
        transferReference: " BANK-REF-123 ",
        payerName: " Test Customer ",
        transferredAt: "2026-12-23T10:00:00.000Z",
        proofPath,
      },
      { fetcher },
    );

    expect(result.status).toBe("submitted");
    const [url, options] = fetcher.mock.calls[0]!;
    expect(new URL(String(url)).pathname).toBe("/rest/v1/payment_submissions");
    const body = JSON.parse(String(options?.body));
    expect(body).toEqual({
      order_id: ORDER_ID,
      transfer_reference: "BANK-REF-123",
      payer_name: "Test Customer",
      transferred_at: "2026-12-23T10:00:00.000Z",
      proof_path: proofPath,
    });
    expect(body.expected_amount).toBeUndefined();
    expect(body.currency_code).toBeUndefined();
    expect(body.status).toBeUndefined();
    expect(body.reviewed_by).toBeUndefined();
  });

  it("normalizes numeric PostgREST amounts returned as JSON numbers", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse([{ ...submission, expected_amount: 45 }]));
    const result = await createPaymentSubmission(
      config,
      { orderId: ORDER_ID, transferReference: "BANK-REF-123" },
      { fetcher },
    );
    expect(result.expected_amount).toBe("45");
  });

  it("loads only unverified payment destinations for the platform-admin queue", async () => {
    const pending = { ...method, is_active: false, is_verified: false };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([pending]));
    const result = await fetchPendingPaymentMethodVerifications(config, { fetcher });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: METHOD_ID, is_verified: false });
    const [url] = fetcher.mock.calls[0]!;
    const requestUrl = new URL(String(url));
    expect(requestUrl.pathname).toBe("/rest/v1/restaurant_payment_methods");
    expect(requestUrl.searchParams.get("is_verified")).toBe("eq.false");
    expect(requestUrl.searchParams.get("limit")).toBe("100");
  });

  it("platform-verifies a destination using only the is_verified flag", async () => {
    const verified = { ...method, is_active: false, is_verified: true };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([verified]));
    const result = await verifyRestaurantPaymentMethodOwnership(config, RESTAURANT_ID, METHOD_ID, {
      fetcher,
    });

    expect(result.is_verified).toBe(true);
    const [url, options] = fetcher.mock.calls[0]!;
    const requestUrl = new URL(String(url));
    expect(requestUrl.searchParams.get("restaurant_id")).toBe("eq." + RESTAURANT_ID);
    expect(requestUrl.searchParams.get("is_verified")).toBe("eq.false");
    expect(JSON.parse(String(options?.body))).toEqual({ is_verified: true });
  });

  it("allows restaurant staff to activate or deactivate only an already verified destination", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse([{ ...method, is_active: false }]));
    const result = await updateRestaurantPaymentMethod(
      config,
      RESTAURANT_ID,
      METHOD_ID,
      { is_active: false },
      { fetcher },
    );

    expect(result.is_active).toBe(false);
    const [url, options] = fetcher.mock.calls[0]!;
    expect(new URL(String(url)).searchParams.get("id")).toBe("eq." + METHOD_ID);
    expect(JSON.parse(String(options?.body))).toEqual({ is_active: false });
  });

  it("lists only submitted payment claims for restaurant owners and managers", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([submission]));
    const result = await fetchRestaurantPaymentSubmissions(config, RESTAURANT_ID, {
      status: "submitted",
      limit: 100,
      fetcher,
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.status).toBe("submitted");
    const [url] = fetcher.mock.calls[0]!;
    const requestUrl = new URL(String(url));
    expect(requestUrl.searchParams.get("restaurant_id")).toBe("eq." + RESTAURANT_ID);
    expect(requestUrl.searchParams.get("status")).toBe("eq.submitted");
  });

  it("loads transfer attempts for one order only when restoring the customer payment state", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([submission]));
    const result = await fetchCustomerPaymentSubmissions(config, {
      orderId: ORDER_ID,
      limit: 5,
      fetcher,
    });
    expect(result).toHaveLength(1);
    const [url] = fetcher.mock.calls[0]!;
    const parsed = new URL(String(url));
    expect(parsed.searchParams.get("order_id")).toBe("eq." + ORDER_ID);
    expect(parsed.searchParams.get("limit")).toBe("5");
  });

  it("verifies an incoming transfer only with a bank-ledger reference and exact amount", async () => {
    const verified = {
      ...submission,
      status: "verified",
      verified_reference: "BANK-STATEMENT-123",
      verified_amount: "45.00",
      verified_currency_code: "ILS",
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse([verified]));
    const result = await reviewPaymentSubmission(
      config,
      RESTAURANT_ID,
      SUBMISSION_ID,
      {
        status: "verified",
        verifiedReference: " BANK-STATEMENT-123 ",
        verifiedAmount: "45.00",
        verifiedCurrencyCode: "ILS",
      },
      { fetcher },
    );

    expect(result.status).toBe("verified");
    const [url, options] = fetcher.mock.calls[0]!;
    const requestUrl = new URL(String(url));
    expect(requestUrl.searchParams.get("status")).toBe("eq.submitted");
    expect(requestUrl.searchParams.get("restaurant_id")).toBe("eq." + RESTAURANT_ID);
    expect(JSON.parse(String(options?.body))).toEqual({
      status: "verified",
      verified_reference: "BANK-STATEMENT-123",
      verified_amount: "45.00",
      verified_currency_code: "ILS",
    });
  });

  it("rejects transfer evidence with an empty rejection reason", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      reviewPaymentSubmission(
        config,
        RESTAURANT_ID,
        SUBMISSION_ID,
        { status: "rejected", reviewNote: " " },
        { fetcher },
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uploads receipt evidence only to the private payment bucket", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 200 }));
    const file = new Blob(["receipt"], { type: "image/jpeg" });
    const proofPath = await uploadPaymentEvidence(config, RESTAURANT_ID, ORDER_ID, file, {
      fetcher,
    });

    expect(proofPath).toMatch(
      new RegExp(
        "^" + RESTAURANT_ID + "/" + ORDER_ID + "/" + USER_ID + "/[0-9a-f-]{36}\\.jpg$",
        "i",
      ),
    );
    const [url, options] = fetcher.mock.calls[0]!;
    expect(new URL(String(url)).pathname).toContain("/storage/v1/object/dawqly-payment-evidence/");
    expect((options?.headers as Record<string, string>)["Content-Type"]).toBe("image/jpeg");
    expect(options?.body).toBe(file);

    await expect(
      uploadPaymentEvidence(
        config,
        RESTAURANT_ID,
        ORDER_ID,
        new Blob(["not allowed"], { type: "text/html" }),
        { fetcher },
      ),
    ).rejects.toMatchObject({ code: "invalid" });
  });

  it("creates a short-lived signed URL for the exact private evidence path", async () => {
    const signedPath =
      "/object/sign/dawqly-payment-evidence/" +
      RESTAURANT_ID +
      "/" +
      ORDER_ID +
      "/" +
      USER_ID +
      "/" +
      PROOF_ID +
      ".jpg?token=abc";
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ signedURL: signedPath }));
    const proofPath = RESTAURANT_ID + "/" + ORDER_ID + "/" + USER_ID + "/" + PROOF_ID + ".jpg";
    const url = await createPaymentEvidenceSignedUrl(config, proofPath, 300, { fetcher });

    expect(new URL(url).origin).toBe("https://example.supabase.co");
    expect(new URL(url).pathname).toBe(
      "/storage/v1/object/sign/dawqly-payment-evidence/" +
        RESTAURANT_ID +
        "/" +
        ORDER_ID +
        "/" +
        USER_ID +
        "/" +
        PROOF_ID +
        ".jpg",
    );
    expect(new URL(url).searchParams.get("token")).toBe("abc");
  });

  it("rejects a signed URL for a different path on the trusted origin", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        signedURL:
          "/object/sign/dawqly-payment-evidence/" +
          RESTAURANT_ID +
          "/" +
          ORDER_ID +
          "/" +
          USER_ID +
          "/other-file.jpg?token=abc",
      }),
    );
    const proofPath = RESTAURANT_ID + "/" + ORDER_ID + "/" + USER_ID + "/" + PROOF_ID + ".jpg";
    await expect(
      createPaymentEvidenceSignedUrl(config, proofPath, 300, { fetcher }),
    ).rejects.toMatchObject({ code: "server" });
  });

  it("rejects signed evidence URLs returned from an untrusted host", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ signedURL: "https://attacker.example/steal-proof" }));
    const proofPath = RESTAURANT_ID + "/" + ORDER_ID + "/" + USER_ID + "/" + PROOF_ID + ".jpg";
    await expect(
      createPaymentEvidenceSignedUrl(config, proofPath, 300, { fetcher }),
    ).rejects.toMatchObject({ code: "server" });
  });
});
