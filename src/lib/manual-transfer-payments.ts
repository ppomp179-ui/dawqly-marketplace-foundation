import type { AuthConfig } from "@/lib/auth-client";
import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

export type ManualTransferConfig = AuthConfig & {
  accessToken: string;
  userId: string;
};

export type RestaurantPaymentMethodType = "bank_transfer" | "wallet_transfer";
export type PaymentSubmissionStatus = "submitted" | "verified" | "rejected";

export type RestaurantPaymentMethod = {
  id: string;
  restaurant_id: string;
  branch_id: string | null;
  method_type: RestaurantPaymentMethodType;
  provider_name: string;
  display_label: string;
  account_holder_name: string;
  account_identifier: string;
  currency_code: string;
  instructions_ar: string;
  instructions_en: string;
  is_active: boolean;
  is_verified: boolean;
  created_at?: string;
  updated_at?: string;
};

export type PaymentSubmission = {
  id: string;
  order_id: string;
  restaurant_id: string;
  customer_id: string;
  payment_method_id: string;
  transfer_reference: string;
  payer_name: string;
  transferred_at: string | null;
  proof_path: string | null;
  expected_amount: string;
  currency_code: string;
  status: PaymentSubmissionStatus;
  review_note: string;
  verified_reference: string | null;
  verified_amount: string | null;
  verified_currency_code: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type RestaurantPaymentMethodInput = {
  restaurant_id: string;
  branch_id: string | null;
  method_type: RestaurantPaymentMethodType;
  provider_name: string;
  display_label: string;
  account_holder_name: string;
  account_identifier: string;
  currency_code: string;
  instructions_ar: string;
  instructions_en: string;
};

export type PaymentMethodPatch = Partial<
  Pick<
    RestaurantPaymentMethodInput,
    | "branch_id"
    | "method_type"
    | "provider_name"
    | "display_label"
    | "account_holder_name"
    | "account_identifier"
    | "currency_code"
    | "instructions_ar"
    | "instructions_en"
  >
> & {
  is_active?: boolean;
};

export class ManualTransferError extends Error {
  constructor(
    message: string,
    public readonly code: "disabled" | "configuration" | "invalid" | "auth" | "network" | "server",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ManualTransferError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
const EVIDENCE_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["application/pdf", "pdf"],
]);

export function isManualTransferPaymentsEnabled(env: {
  VITE_DAWQLY_MANUAL_TRANSFER_MODE?: string;
  VITE_DAWQLY_AUTH_MODE?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}): boolean {
  const publicKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim();
  return (
    env.VITE_DAWQLY_MANUAL_TRANSFER_MODE?.trim().toLowerCase() === "live" &&
    env.VITE_DAWQLY_AUTH_MODE?.trim().toLowerCase() === "live" &&
    getTrustedSupabaseOrigin(env.VITE_SUPABASE_URL ?? "") !== null &&
    isSupabasePublishableKey(publicKey ?? "")
  );
}

function validateConfig(config: ManualTransferConfig): URL {
  const origin = getTrustedSupabaseOrigin(config.url, { allowLoopback: true });
  if (
    !origin ||
    !isSupabasePublishableKey(config.publishableKey) ||
    !isAuthenticatedSupabaseUserToken(config.accessToken, config.userId) ||
    !UUID.test(config.userId)
  ) {
    throw new ManualTransferError(
      "Manual transfer payments require a valid authenticated Supabase user session.",
      "configuration",
    );
  }
  return origin;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function fail(message: string, code: ManualTransferError["code"] = "invalid"): never {
  throw new ManualTransferError(message, code);
}

function parseMethod(value: unknown, restaurantId: string): RestaurantPaymentMethod {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    value["restaurant_id"] !== restaurantId ||
    (value["branch_id"] !== null &&
      (typeof value["branch_id"] !== "string" || !UUID.test(value["branch_id"]))) ||
    (value["method_type"] !== "bank_transfer" && value["method_type"] !== "wallet_transfer") ||
    typeof value["provider_name"] !== "string" ||
    typeof value["display_label"] !== "string" ||
    typeof value["account_holder_name"] !== "string" ||
    typeof value["account_identifier"] !== "string" ||
    typeof value["currency_code"] !== "string" ||
    !/^[A-Z]{3}$/.test(value["currency_code"]) ||
    typeof value["instructions_ar"] !== "string" ||
    typeof value["instructions_en"] !== "string" ||
    typeof value["is_active"] !== "boolean" ||
    typeof value["is_verified"] !== "boolean"
  ) {
    fail("A restaurant transfer destination failed validation.", "server");
  }
  const method: RestaurantPaymentMethod = {
    id: value["id"],
    restaurant_id: restaurantId,
    branch_id: value["branch_id"] as string | null,
    method_type: value["method_type"],
    provider_name: value["provider_name"],
    display_label: value["display_label"],
    account_holder_name: value["account_holder_name"],
    account_identifier: value["account_identifier"],
    currency_code: value["currency_code"],
    instructions_ar: value["instructions_ar"],
    instructions_en: value["instructions_en"],
    is_active: value["is_active"],
    is_verified: value["is_verified"],
  };
  if (typeof value["created_at"] === "string") method.created_at = value["created_at"];
  if (typeof value["updated_at"] === "string") method.updated_at = value["updated_at"];
  return method;
}

function normalizeMoney(value: unknown): string {
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)) return value;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    const normalized = String(value);
    if (/^\d+(?:\.\d+)?$/.test(normalized)) return normalized;
  }
  fail("A payment amount failed validation.", "server");
}

function isMoneyValue(value: unknown): boolean {
  return (
    (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)) ||
    (typeof value === "number" && Number.isFinite(value) && value >= 0)
  );
}

function parseSubmission(value: unknown, restaurantId: string): PaymentSubmission {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    !UUID.test(value["id"]) ||
    typeof value["order_id"] !== "string" ||
    !UUID.test(value["order_id"]) ||
    value["restaurant_id"] !== restaurantId ||
    typeof value["customer_id"] !== "string" ||
    !UUID.test(value["customer_id"]) ||
    typeof value["payment_method_id"] !== "string" ||
    !UUID.test(value["payment_method_id"]) ||
    typeof value["transfer_reference"] !== "string" ||
    typeof value["payer_name"] !== "string" ||
    (value["transferred_at"] !== null && typeof value["transferred_at"] !== "string") ||
    (value["proof_path"] !== null && typeof value["proof_path"] !== "string") ||
    !isMoneyValue(value["expected_amount"]) ||
    typeof value["currency_code"] !== "string" ||
    !/^[A-Z]{3}$/.test(value["currency_code"]) ||
    (value["status"] !== "submitted" &&
      value["status"] !== "verified" &&
      value["status"] !== "rejected") ||
    typeof value["review_note"] !== "string" ||
    (value["verified_reference"] !== null && typeof value["verified_reference"] !== "string") ||
    (value["verified_amount"] !== null && !isMoneyValue(value["verified_amount"])) ||
    (value["verified_currency_code"] !== null &&
      typeof value["verified_currency_code"] !== "string") ||
    (value["reviewed_at"] !== null && typeof value["reviewed_at"] !== "string") ||
    typeof value["created_at"] !== "string" ||
    typeof value["updated_at"] !== "string"
  ) {
    fail("A payment submission failed validation.", "server");
  }
  return {
    id: value["id"],
    order_id: value["order_id"],
    restaurant_id: restaurantId,
    customer_id: value["customer_id"],
    payment_method_id: value["payment_method_id"],
    transfer_reference: value["transfer_reference"],
    payer_name: value["payer_name"],
    transferred_at: value["transferred_at"] as string | null,
    proof_path: value["proof_path"] as string | null,
    expected_amount: normalizeMoney(value["expected_amount"]),
    currency_code: value["currency_code"],
    status: value["status"],
    review_note: value["review_note"],
    verified_reference: value["verified_reference"] as string | null,
    verified_amount:
      value["verified_amount"] === null ? null : normalizeMoney(value["verified_amount"]),
    verified_currency_code: value["verified_currency_code"] as string | null,
    reviewed_at: value["reviewed_at"] as string | null,
    created_at: value["created_at"],
    updated_at: value["updated_at"],
  };
}

async function requestJson(
  config: ManualTransferConfig,
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH";
    body?: Record<string, unknown>;
    headers?: Record<string, string>;
    signal?: AbortSignal;
    rawBody?: BodyInit;
  } = {},
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const url = new URL(path, validateConfig(config));
  let response: Response;
  try {
    response = await fetcher(url, {
      method: options.method ?? "GET",
      cache: "no-store",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.accessToken}`,
        Accept: "application/json",
        ...(options.body === undefined && options.rawBody === undefined
          ? {}
          : { ...(options.body === undefined ? {} : { "Content-Type": "application/json" }) }),
        ...(options.headers ?? {}),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      ...(options.rawBody === undefined ? {} : { body: options.rawBody }),
      ...(options.signal ? { ...(options.signal ? { signal: options.signal } : {}) } : {}),
    });
  } catch {
    if (options.signal?.aborted) throw new DOMException("Request aborted", "AbortError");
    throw new ManualTransferError("Could not reach the manual transfer service.", "network");
  }

  const raw = await response.text();
  let payload: unknown = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new ManualTransferError(
        "Your session expired or your account is not allowed to perform this action.",
        "auth",
        response.status,
      );
    }
    if ([400, 409, 422].includes(response.status)) {
      throw new ManualTransferError(
        "The transfer information was rejected. Check the details and try again.",
        "invalid",
        response.status,
      );
    }
    throw new ManualTransferError(
      "The transfer service returned an unexpected error.",
      "server",
      response.status,
    );
  }
  return payload;
}

function asRows(value: unknown, label: string): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.some((row) => !isRecord(row))) {
    fail(`The ${label} response is invalid.`, "server");
  }
  return value;
}

function queryPath(table: string, filters: Record<string, string>): string {
  const params = new URLSearchParams(filters);
  return `/rest/v1/${table}?${params.toString()}`;
}

export type CustomerTransferOrderDetails = {
  id: string;
  restaurant_id: string;
  payment_method_id: string;
  total: string;
  currency_code: string;
  status: string;
};

export async function fetchCustomerTransferOrderDetails(
  config: ManualTransferConfig,
  orderId: string,
  paymentMethodId: string,
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {},
): Promise<CustomerTransferOrderDetails> {
  if (!UUID.test(orderId) || !UUID.test(paymentMethodId)) {
    fail("Invalid order or payment destination identifier.");
  }
  const result = await requestJson(
    config,
    queryPath("orders", {
      select: "id,restaurant_id,payment_method_id,total,currency_code,status",
      id: `eq.${orderId}`,
      customer_id: `eq.${config.userId}`,
      payment_method_id: `eq.${paymentMethodId}`,
      limit: "1",
    }),
    { ...(options.signal ? { signal: options.signal } : {}) },
    options.fetcher,
  );
  const rows = asRows(result, "customer transfer order");
  const row = rows[0];
  if (
    rows.length !== 1 ||
    !row ||
    row["id"] !== orderId ||
    typeof row["restaurant_id"] !== "string" ||
    !UUID.test(row["restaurant_id"]) ||
    row["payment_method_id"] !== paymentMethodId ||
    !isMoneyValue(row["total"]) ||
    typeof row["currency_code"] !== "string" ||
    !/^[A-Z]{3}$/.test(row["currency_code"]) ||
    typeof row["status"] !== "string"
  ) {
    fail(
      "The confirmed order amount or selected payment destination could not be verified.",
      "server",
    );
  }
  return {
    id: orderId,
    restaurant_id: row["restaurant_id"],
    payment_method_id: paymentMethodId,
    total: normalizeMoney(row["total"]),
    currency_code: row["currency_code"],
    status: row["status"],
  };
}

export async function fetchRestaurantPaymentMethods(
  config: ManualTransferConfig,
  restaurantId: string,
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {},
): Promise<RestaurantPaymentMethod[]> {
  if (!UUID.test(restaurantId)) fail("Invalid restaurant identifier.");
  const result = await requestJson(
    config,
    queryPath("restaurant_payment_methods", {
      select:
        "id,restaurant_id,branch_id,method_type,provider_name,display_label,account_holder_name,account_identifier,currency_code,instructions_ar,instructions_en,is_active,is_verified,created_at,updated_at",
      restaurant_id: `eq.${restaurantId}`,
      order: "created_at.desc,id.asc",
      limit: "50",
    }),
    { ...(options.signal ? { signal: options.signal } : {}) },
    options.fetcher,
  );
  return asRows(result, "restaurant payment methods").map((row) => parseMethod(row, restaurantId));
}

/**
 * Reads only the destination already attached to one of the signed-in customer's
 * own orders. The selected-order RLS policy is the authority for this lookup.
 */
export async function fetchCustomerPaymentMethod(
  config: ManualTransferConfig,
  restaurantId: string,
  paymentMethodId: string,
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {},
): Promise<RestaurantPaymentMethod | null> {
  if (!UUID.test(restaurantId) || !UUID.test(paymentMethodId)) {
    fail("Invalid restaurant payment destination identifier.");
  }
  const result = await requestJson(
    config,
    queryPath("restaurant_payment_methods", {
      select:
        "id,restaurant_id,branch_id,method_type,provider_name,display_label,account_holder_name,account_identifier,currency_code,instructions_ar,instructions_en,is_active,is_verified,created_at,updated_at",
      id: `eq.${paymentMethodId}`,
      restaurant_id: `eq.${restaurantId}`,
      limit: "1",
    }),
    { ...(options.signal ? { signal: options.signal } : {}) },
    options.fetcher,
  );
  const rows = asRows(result, "customer order payment destination");
  if (rows.length === 0) return null;
  if (rows.length !== 1) {
    fail("The customer order payment destination response is ambiguous.", "server");
  }
  const method = parseMethod(rows[0], restaurantId);
  if (method.id !== paymentMethodId) {
    fail("The customer order payment destination did not match the stored order.", "server");
  }
  return method;
}

/**
 * Platform-admin only. The database RLS policy and trigger independently enforce
 * this boundary; the browser cannot grant itself the platform role.
 */
export async function fetchPendingPaymentMethodVerifications(
  config: ManualTransferConfig,
  options: { limit?: number; signal?: AbortSignal; fetcher?: typeof fetch } = {},
): Promise<RestaurantPaymentMethod[]> {
  const limit = options.limit ?? 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    fail("Invalid platform payment verification queue limit.");
  }
  const result = await requestJson(
    config,
    queryPath("restaurant_payment_methods", {
      select:
        "id,restaurant_id,branch_id,method_type,provider_name,display_label,account_holder_name,account_identifier,currency_code,instructions_ar,instructions_en,is_active,is_verified,created_at,updated_at",
      is_verified: "eq.false",
      order: "created_at.asc,id.asc",
      limit: String(limit),
    }),
    { ...(options.signal ? { signal: options.signal } : {}) },
    options.fetcher,
  );
  return asRows(result, "pending platform payment verifications").map((row) => {
    if (row["is_verified"] !== false) {
      fail("The platform verification queue returned a non-pending destination.", "server");
    }
    return parseMethod(row, String(row["restaurant_id"] ?? ""));
  });
}

export async function verifyRestaurantPaymentMethodOwnership(
  config: ManualTransferConfig,
  restaurantId: string,
  methodId: string,
  options: { fetcher?: typeof fetch } = {},
): Promise<RestaurantPaymentMethod> {
  if (!UUID.test(restaurantId) || !UUID.test(methodId)) {
    fail("Invalid restaurant payment destination identifier.");
  }
  const result = await requestJson(
    config,
    queryPath("restaurant_payment_methods", {
      id: `eq.${methodId}`,
      restaurant_id: `eq.${restaurantId}`,
      is_verified: "eq.false",
      select:
        "id,restaurant_id,branch_id,method_type,provider_name,display_label,account_holder_name,account_identifier,currency_code,instructions_ar,instructions_en,is_active,is_verified,created_at,updated_at",
    }),
    {
      method: "PATCH",
      body: { is_verified: true },
      headers: { Prefer: "return=representation" },
    },
    options.fetcher,
  );
  const rows = asRows(result, "platform-verified payment destination");
  if (rows.length !== 1) {
    fail("This payment destination was already verified or is no longer available.", "server");
  }
  const verified = parseMethod(rows[0], restaurantId);
  if (!verified.is_verified) fail("The platform verification was not recorded.", "server");
  return verified;
}

export async function fetchVerifiedRestaurantPaymentMethods(
  config: ManualTransferConfig,
  restaurantId: string,
  currencyCode: string,
  branchId: string,
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {},
): Promise<RestaurantPaymentMethod[]> {
  if (!UUID.test(restaurantId) || !UUID.test(branchId) || !/^[A-Z]{3}$/.test(currencyCode)) {
    fail("Invalid restaurant, branch or currency.");
  }
  const result = await requestJson(
    config,
    queryPath("restaurant_payment_methods", {
      select:
        "id,restaurant_id,branch_id,method_type,provider_name,display_label,account_holder_name,account_identifier,currency_code,instructions_ar,instructions_en,is_active,is_verified",
      restaurant_id: `eq.${restaurantId}`,
      currency_code: `eq.${currencyCode}`,
      is_active: "eq.true",
      is_verified: "eq.true",
      or: `(branch_id.is.null,branch_id.eq.${branchId})`,
      order: "created_at.asc,id.asc",
      limit: "30",
    }),
    { ...(options.signal ? { signal: options.signal } : {}) },
    options.fetcher,
  );
  return asRows(result, "verified restaurant payment methods")
    .map((row) => parseMethod(row, restaurantId))
    .filter(
      (method) =>
        method.is_active &&
        method.is_verified &&
        method.currency_code === currencyCode &&
        (method.branch_id === null || method.branch_id === branchId),
    );
}

export async function createRestaurantPaymentMethod(
  config: ManualTransferConfig,
  input: RestaurantPaymentMethodInput,
  options: { fetcher?: typeof fetch } = {},
): Promise<RestaurantPaymentMethod> {
  if (
    !UUID.test(input.restaurant_id) ||
    (input.branch_id !== null && !UUID.test(input.branch_id)) ||
    (input.method_type !== "bank_transfer" && input.method_type !== "wallet_transfer") ||
    input.provider_name.trim().length < 2 ||
    input.provider_name.length > 100 ||
    input.display_label.length > 120 ||
    input.account_holder_name.trim().length < 2 ||
    input.account_holder_name.length > 160 ||
    input.account_identifier.trim().length < 3 ||
    input.account_identifier.length > 160 ||
    !/^[A-Z]{3}$/.test(input.currency_code) ||
    input.instructions_ar.length > 1200 ||
    input.instructions_en.length > 1200
  ) {
    fail("The payment destination details are invalid.");
  }
  const payload = {
    id: crypto.randomUUID(),
    ...input,
    provider_name: input.provider_name.trim(),
    display_label: input.display_label.trim(),
    account_holder_name: input.account_holder_name.trim(),
    account_identifier: input.account_identifier.trim(),
    instructions_ar: input.instructions_ar.trim(),
    instructions_en: input.instructions_en.trim(),
    is_active: false,
  };
  const result = await requestJson(
    config,
    queryPath("restaurant_payment_methods", {
      select:
        "id,restaurant_id,branch_id,method_type,provider_name,display_label,account_holder_name,account_identifier,currency_code,instructions_ar,instructions_en,is_active,is_verified,created_at,updated_at",
    }),
    {
      method: "POST",
      body: payload,
      headers: { Prefer: "return=representation" },
    },
    options.fetcher,
  );
  const rows = asRows(result, "created payment method");
  if (rows.length !== 1) fail("The payment destination was not created.", "server");
  return parseMethod(rows[0], input.restaurant_id);
}

export async function updateRestaurantPaymentMethod(
  config: ManualTransferConfig,
  restaurantId: string,
  methodId: string,
  patch: PaymentMethodPatch,
  options: { fetcher?: typeof fetch } = {},
): Promise<RestaurantPaymentMethod> {
  if (!UUID.test(restaurantId) || !UUID.test(methodId) || Object.keys(patch).length === 0) {
    fail("Invalid payment destination update.");
  }
  if (patch.currency_code !== undefined && !/^[A-Z]{3}$/.test(patch.currency_code)) {
    fail("Invalid payment destination currency.");
  }
  const result = await requestJson(
    config,
    queryPath("restaurant_payment_methods", {
      id: `eq.${methodId}`,
      restaurant_id: `eq.${restaurantId}`,
      select:
        "id,restaurant_id,branch_id,method_type,provider_name,display_label,account_holder_name,account_identifier,currency_code,instructions_ar,instructions_en,is_active,is_verified,created_at,updated_at",
    }),
    { method: "PATCH", body: patch, headers: { Prefer: "return=representation" } },
    options.fetcher,
  );
  const rows = asRows(result, "updated payment method");
  if (rows.length !== 1) fail("The payment destination was not updated.", "server");
  return parseMethod(rows[0], restaurantId);
}

function evidenceExtension(file: Blob): string {
  if (file.size < 1 || file.size > MAX_EVIDENCE_BYTES) {
    fail("A receipt file must be 1 byte to 5 MiB.");
  }
  const extension = EVIDENCE_TYPES.get(file.type.toLowerCase());
  if (!extension) {
    fail("Receipts must be JPEG, PNG, WebP or PDF.");
  }
  return extension;
}

export async function uploadPaymentEvidence(
  config: ManualTransferConfig,
  restaurantId: string,
  orderId: string,
  file: Blob,
  options: { fetcher?: typeof fetch } = {},
): Promise<string> {
  if (!UUID.test(restaurantId) || !UUID.test(orderId))
    fail("Invalid order or restaurant identifier.");
  const extension = evidenceExtension(file);
  const path = `${restaurantId}/${orderId}/${config.userId}/${crypto.randomUUID()}.${extension}`;
  const objectPath = path.split("/").map(encodeURIComponent).join("/");
  await requestJson(
    config,
    `/storage/v1/object/dawqly-payment-evidence/${objectPath}`,
    {
      method: "POST",
      rawBody: file,
      headers: {
        "Content-Type": file.type,
        "x-upsert": "false",
      },
    },
    options.fetcher,
  );
  return path;
}

export async function createPaymentSubmission(
  config: ManualTransferConfig,
  input: {
    orderId: string;
    transferReference: string;
    payerName?: string;
    transferredAt?: string | null;
    proofPath?: string | null;
  },
  options: { fetcher?: typeof fetch } = {},
): Promise<PaymentSubmission> {
  if (
    !UUID.test(input.orderId) ||
    input.transferReference.trim().length < 2 ||
    input.transferReference.length > 120 ||
    (input.payerName?.length ?? 0) > 160 ||
    (input.proofPath !== undefined &&
      input.proofPath !== null &&
      !new RegExp(
        `^[0-9a-f-]{36}/${input.orderId}/${config.userId}/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp|pdf)$`,
        "i",
      ).test(input.proofPath))
  ) {
    fail("The transfer reference or supporting details are invalid.");
  }
  // restaurant_id, customer_id, method, expected amount, currency and status are
  // derived by a database trigger from the customer's own stored order.
  const result = await requestJson(
    config,
    queryPath("payment_submissions", {
      select:
        "id,order_id,restaurant_id,customer_id,payment_method_id,transfer_reference,payer_name,transferred_at,proof_path,expected_amount,currency_code,status,review_note,verified_reference,verified_amount,verified_currency_code,reviewed_at,created_at,updated_at",
    }),
    {
      method: "POST",
      body: {
        order_id: input.orderId,
        transfer_reference: input.transferReference.trim(),
        payer_name: input.payerName?.trim() ?? "",
        transferred_at: input.transferredAt ?? null,
        proof_path: input.proofPath ?? null,
      },
      headers: { Prefer: "return=representation" },
    },
    options.fetcher,
  );
  const rows = asRows(result, "payment submission");
  if (rows.length !== 1) fail("The transfer evidence was not recorded.", "server");
  const row = rows[0];
  if (!row || typeof row["restaurant_id"] !== "string") {
    fail("The payment submission response is missing its restaurant identity.", "server");
  }
  return parseSubmission(row, row["restaurant_id"]);
}

export async function fetchRestaurantPaymentSubmissions(
  config: ManualTransferConfig,
  restaurantId: string,
  options: {
    status?: PaymentSubmissionStatus;
    limit?: number;
    signal?: AbortSignal;
    fetcher?: typeof fetch;
  } = {},
): Promise<PaymentSubmission[]> {
  if (!UUID.test(restaurantId)) fail("Invalid restaurant identifier.");
  const limit = options.limit ?? 50;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail("Invalid payment queue limit.");
  const filters: Record<string, string> = {
    select:
      "id,order_id,restaurant_id,customer_id,payment_method_id,transfer_reference,payer_name,transferred_at,proof_path,expected_amount,currency_code,status,review_note,verified_reference,verified_amount,verified_currency_code,reviewed_at,created_at,updated_at",
    restaurant_id: `eq.${restaurantId}`,
    order: "created_at.desc,id.desc",
    limit: String(limit),
  };
  if (options.status) filters["status"] = `eq.${options.status}`;
  const result = await requestJson(
    config,
    queryPath("payment_submissions", filters),
    { ...(options.signal ? { signal: options.signal } : {}) },
    options.fetcher,
  );
  return asRows(result, "restaurant payment submissions").map((row) =>
    parseSubmission(row, restaurantId),
  );
}

export async function fetchCustomerPaymentSubmissions(
  config: ManualTransferConfig,
  options: {
    orderId?: string;
    limit?: number;
    signal?: AbortSignal;
    fetcher?: typeof fetch;
  } = {},
): Promise<PaymentSubmission[]> {
  const limit = options.limit ?? 30;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail("Invalid payment history limit.");
  if (options.orderId !== undefined && !UUID.test(options.orderId)) {
    fail("Invalid order identifier for payment history.");
  }
  const result = await requestJson(
    config,
    queryPath("payment_submissions", {
      select:
        "id,order_id,restaurant_id,customer_id,payment_method_id,transfer_reference,payer_name,transferred_at,proof_path,expected_amount,currency_code,status,review_note,verified_reference,verified_amount,verified_currency_code,reviewed_at,created_at,updated_at",
      ...(options.orderId ? { order_id: "eq." + options.orderId } : {}),
      order: "created_at.desc,id.desc",
      limit: String(limit),
    }),
    { ...(options.signal ? { signal: options.signal } : {}) },
    options.fetcher,
  );
  const rows = asRows(result, "customer payment submissions");
  return rows.map((row) => parseSubmission(row, row["restaurant_id"] as string));
}

export async function reviewPaymentSubmission(
  config: ManualTransferConfig,
  restaurantId: string,
  submissionId: string,
  review:
    | {
        status: "verified";
        verifiedReference: string;
        verifiedAmount: string;
        verifiedCurrencyCode: string;
      }
    | { status: "rejected"; reviewNote: string },
  options: { fetcher?: typeof fetch } = {},
): Promise<PaymentSubmission> {
  if (!UUID.test(restaurantId) || !UUID.test(submissionId)) {
    fail("Invalid payment review identifier.");
  }
  let body: Record<string, unknown>;
  if (review.status === "verified") {
    const verifiedReference = review.verifiedReference.trim();
    const verifiedAmount = review.verifiedAmount.trim();
    const verifiedCurrencyCode = review.verifiedCurrencyCode.trim();
    if (
      verifiedReference.length < 2 ||
      verifiedReference.length > 120 ||
      !/^\d+(?:\.\d+)?$/.test(verifiedAmount) ||
      !/^[A-Z]{3}$/.test(verifiedCurrencyCode)
    ) {
      fail("A valid bank-ledger match or rejection reason is required.");
    }
    body = {
      status: "verified",
      verified_reference: verifiedReference,
      verified_amount: verifiedAmount,
      verified_currency_code: verifiedCurrencyCode,
    };
  } else {
    const reviewNote = review.reviewNote.trim();
    if (reviewNote.length < 3 || reviewNote.length > 500) {
      fail("A valid bank-ledger match or rejection reason is required.");
    }
    body = {
      status: "rejected",
      review_note: reviewNote,
    };
  }
  const result = await requestJson(
    config,
    queryPath("payment_submissions", {
      id: `eq.${submissionId}`,
      restaurant_id: `eq.${restaurantId}`,
      status: "eq.submitted",
      select:
        "id,order_id,restaurant_id,customer_id,payment_method_id,transfer_reference,payer_name,transferred_at,proof_path,expected_amount,currency_code,status,review_note,verified_reference,verified_amount,verified_currency_code,reviewed_at,created_at,updated_at",
    }),
    { method: "PATCH", body, headers: { Prefer: "return=representation" } },
    options.fetcher,
  );
  const rows = asRows(result, "reviewed payment submission");
  if (rows.length !== 1) fail("This transfer was already reviewed or is not available.", "server");
  return parseSubmission(rows[0], restaurantId);
}

export async function createPaymentEvidenceSignedUrl(
  config: ManualTransferConfig,
  proofPath: string,
  expiresInSeconds = 300,
  options: { fetcher?: typeof fetch } = {},
): Promise<string> {
  if (
    typeof proofPath !== "string" ||
    !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf)$/i.test(
      proofPath,
    ) ||
    !Number.isInteger(expiresInSeconds) ||
    expiresInSeconds < 60 ||
    expiresInSeconds > 600
  ) {
    fail("Invalid private payment evidence path or URL expiry.");
  }
  const objectPath = proofPath.split("/").map(encodeURIComponent).join("/");
  const result = await requestJson(
    config,
    `/storage/v1/object/sign/dawqly-payment-evidence/${objectPath}`,
    { method: "POST", body: { expiresIn: expiresInSeconds } },
    options.fetcher,
  );
  if (!isRecord(result)) fail("The private evidence URL response is invalid.", "server");
  const rawUrl = result["signedURL"] ?? result["signedUrl"];
  if (typeof rawUrl !== "string") fail("The private evidence URL is missing.", "server");
  const origin = validateConfig(config);
  const normalizedSignedPath = rawUrl.startsWith("/object/sign/")
    ? `/storage/v1${rawUrl}`
    : rawUrl.startsWith("object/sign/")
      ? `/storage/v1/${rawUrl}`
      : rawUrl;
  const signed = new URL(normalizedSignedPath, origin);
  const expectedPath = `/storage/v1/object/sign/dawqly-payment-evidence/${objectPath}`;
  if (signed.origin !== origin.origin || signed.pathname !== expectedPath) {
    fail("The evidence service returned an untrusted URL.", "server");
  }
  return signed.toString();
}
