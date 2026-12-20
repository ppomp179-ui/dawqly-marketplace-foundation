import type { AuthConfig } from "@/lib/auth-client";
import {
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

export type CustomerAccountConfig = AuthConfig & {
  accessToken: string;
  userId: string;
};

export type CustomerProfile = {
  user_id: string;
  display_name: string;
  preferred_locale: "ar" | "en";
  created_at: string;
  updated_at: string;
};

export type CustomerAddressLabel = "home" | "work" | "other";

export type CustomerAddressInput = {
  label: CustomerAddressLabel;
  recipient_name: string;
  phone: string;
  city: string;
  address_line: string;
  details: string;
};

export type CustomerAddress = CustomerAddressInput & {
  id: string;
  user_id: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

export class CustomerAccountError extends Error {
  constructor(
    message: string,
    public readonly code: "configuration" | "invalid" | "auth" | "network" | "server" | "not-found",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "CustomerAccountError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ADDRESS_COLUMNS =
  "id,user_id,label,recipient_name,phone,city,address_line,details,is_default,created_at,updated_at";

function validateConfig(config: CustomerAccountConfig): URL {
  const origin = getTrustedSupabaseOrigin(config.url, { allowLoopback: true });
  if (
    !origin ||
    !isSupabasePublishableKey(config.publishableKey) ||
    !isAuthenticatedSupabaseUserToken(config.accessToken, config.userId) ||
    !UUID.test(config.userId)
  ) {
    throw new CustomerAccountError(
      "Customer account configuration is incomplete or contains a privileged token.",
      "configuration",
    );
  }
  return origin;
}

function validateAddress(input: CustomerAddressInput): CustomerAddressInput {
  const value = {
    label: input.label,
    recipient_name: input.recipient_name.trim(),
    phone: input.phone.trim(),
    city: input.city.trim(),
    address_line: input.address_line.trim(),
    details: input.details.trim(),
  };

  if (!["home", "work", "other"].includes(value.label)) {
    throw new CustomerAccountError("Choose a valid address label.", "invalid");
  }
  if (value.recipient_name.length < 1 || value.recipient_name.length > 160) {
    throw new CustomerAccountError("Recipient name must contain 1–160 characters.", "invalid");
  }
  if (!/^[+0-9() -]{5,40}$/.test(value.phone)) {
    throw new CustomerAccountError("Enter a valid phone number.", "invalid");
  }
  if (value.city.length < 1 || value.city.length > 120) {
    throw new CustomerAccountError("City must contain 1–120 characters.", "invalid");
  }
  if (value.address_line.length < 3 || value.address_line.length > 500) {
    throw new CustomerAccountError("Address must contain 3–500 characters.", "invalid");
  }
  if (value.details.length > 500) {
    throw new CustomerAccountError("Additional details must not exceed 500 characters.", "invalid");
  }
  return value;
}

function endpoint(config: CustomerAccountConfig, path: string): URL {
  return new URL(path, validateConfig(config));
}

async function request(
  config: CustomerAccountConfig,
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: Record<string, unknown>;
    prefer?: string;
  } = {},
  fetcher: typeof fetch = fetch,
): Promise<{ status: number; payload: unknown }> {
  const url = endpoint(config, path);

  let response: Response;
  try {
    response = await fetcher(url, {
      method: options.method ?? "GET",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.accessToken}`,
        Accept: "application/json",
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(options.prefer ? { Prefer: options.prefer } : {}),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
  } catch {
    throw new CustomerAccountError(
      "Could not reach the customer account service. Check your connection.",
      "network",
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new CustomerAccountError(
        "Your session expired or this action is not permitted.",
        "auth",
        response.status,
      );
    }
    if (response.status === 404) {
      throw new CustomerAccountError(
        "The requested customer record was not found.",
        "not-found",
        404,
      );
    }
    if (response.status === 400 || response.status === 409 || response.status === 422) {
      throw new CustomerAccountError(
        "The server rejected the supplied customer data.",
        "invalid",
        response.status,
      );
    }
    throw new CustomerAccountError(
      "The customer account service returned an error.",
      "server",
      response.status,
    );
  }

  return { status: response.status, payload };
}

function requireRows<T>(payload: unknown, expectedCount: number): T[] {
  if (!Array.isArray(payload) || payload.length !== expectedCount) {
    throw new CustomerAccountError(
      "The customer service returned an unexpected response.",
      "server",
    );
  }
  return payload as T[];
}

function requireSingleRow<T>(payload: unknown): T {
  if (!Array.isArray(payload) || payload.length !== 1 || payload[0] === undefined) {
    throw new CustomerAccountError(
      "The customer service returned an unexpected response.",
      "server",
    );
  }
  return payload[0] as T;
}

export async function fetchCustomerProfile(
  config: CustomerAccountConfig,
  fetcher: typeof fetch = fetch,
): Promise<CustomerProfile> {
  const path = `/rest/v1/profiles?select=user_id,display_name,preferred_locale,created_at,updated_at&user_id=eq.${config.userId}`;
  const { payload } = await request(config, path, {}, fetcher);
  const profile = requireSingleRow<CustomerProfile>(payload);
  if (profile.user_id !== config.userId) {
    throw new CustomerAccountError(
      "The profile does not belong to the signed-in customer.",
      "server",
    );
  }
  return profile;
}

export async function updateCustomerProfile(
  config: CustomerAccountConfig,
  input: { display_name: string; preferred_locale: "ar" | "en" },
  fetcher: typeof fetch = fetch,
): Promise<CustomerProfile> {
  const displayName = input.display_name.trim();
  if (displayName.length < 1 || displayName.length > 160) {
    throw new CustomerAccountError("Display name must contain 1–160 characters.", "invalid");
  }
  if (input.preferred_locale !== "ar" && input.preferred_locale !== "en") {
    throw new CustomerAccountError("Choose a supported language.", "invalid");
  }
  const path = `/rest/v1/profiles?user_id=eq.${config.userId}&select=user_id,display_name,preferred_locale,created_at,updated_at`;
  const { payload } = await request(
    config,
    path,
    {
      method: "PATCH",
      body: { display_name: displayName, preferred_locale: input.preferred_locale },
      prefer: "return=representation",
    },
    fetcher,
  );
  const profile = requireSingleRow<CustomerProfile>(payload);
  if (profile.user_id !== config.userId) {
    throw new CustomerAccountError(
      "The profile does not belong to the signed-in customer.",
      "server",
    );
  }
  return profile;
}

export async function fetchCustomerAddresses(
  config: CustomerAccountConfig,
  fetcher: typeof fetch = fetch,
): Promise<CustomerAddress[]> {
  const path = `/rest/v1/customer_addresses?select=${ADDRESS_COLUMNS}&user_id=eq.${config.userId}&order=is_default.desc,created_at.desc,id.asc`;
  const { payload } = await request(config, path, {}, fetcher);
  if (!Array.isArray(payload)) {
    throw new CustomerAccountError(
      "The customer service returned an unexpected address list.",
      "server",
    );
  }
  return payload as CustomerAddress[];
}

export async function createCustomerAddress(
  config: CustomerAccountConfig,
  input: CustomerAddressInput,
  fetcher: typeof fetch = fetch,
): Promise<CustomerAddress> {
  const value = validateAddress(input);
  const path = `/rest/v1/customer_addresses?select=${ADDRESS_COLUMNS}`;
  const { payload } = await request(
    config,
    path,
    {
      method: "POST",
      body: { ...value, user_id: config.userId, is_default: false },
      prefer: "return=representation",
    },
    fetcher,
  );
  const address = requireSingleRow<CustomerAddress>(payload);
  if (address.user_id !== config.userId || address.is_default) {
    throw new CustomerAccountError("The saved address failed ownership validation.", "server");
  }
  return address;
}

export async function updateCustomerAddress(
  config: CustomerAccountConfig,
  addressId: string,
  input: CustomerAddressInput,
  fetcher: typeof fetch = fetch,
): Promise<CustomerAddress> {
  if (!UUID.test(addressId)) {
    throw new CustomerAccountError("Invalid address identifier.", "invalid");
  }
  const value = validateAddress(input);
  const path = `/rest/v1/customer_addresses?id=eq.${addressId}&user_id=eq.${config.userId}&select=${ADDRESS_COLUMNS}`;
  const { payload } = await request(
    config,
    path,
    { method: "PATCH", body: value, prefer: "return=representation" },
    fetcher,
  );
  const address = requireSingleRow<CustomerAddress>(payload);
  if (address.id !== addressId || address.user_id !== config.userId) {
    throw new CustomerAccountError("The saved address failed ownership validation.", "server");
  }
  return address;
}

export async function deleteCustomerAddress(
  config: CustomerAccountConfig,
  addressId: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (!UUID.test(addressId)) {
    throw new CustomerAccountError("Invalid address identifier.", "invalid");
  }
  const path = `/rest/v1/customer_addresses?id=eq.${addressId}&user_id=eq.${config.userId}&select=id`;
  const { payload } = await request(
    config,
    path,
    { method: "DELETE", prefer: "return=representation" },
    fetcher,
  );
  requireRows<{ id: string }>(payload, 1);
}

export async function setDefaultCustomerAddress(
  config: CustomerAccountConfig,
  addressId: string | null,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  if (addressId !== null && !UUID.test(addressId)) {
    throw new CustomerAccountError("Invalid address identifier.", "invalid");
  }
  const { payload } = await request(
    config,
    "/rest/v1/rpc/set_default_customer_address",
    { method: "POST", body: { p_address_id: addressId } },
    fetcher,
  );
  if (payload !== addressId) {
    throw new CustomerAccountError(
      "The server did not confirm the default address change.",
      "server",
    );
  }
  return payload as string | null;
}
