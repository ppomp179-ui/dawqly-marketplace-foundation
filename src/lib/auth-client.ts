import {
  decodeJwtClaims,
  getTrustedSupabaseOrigin,
  isAuthenticatedSupabaseUserToken,
  isSupabasePublishableKey,
} from "@/lib/supabase-client-security";

export type AuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
  is_anonymous?: boolean;
};

export type AuthSession = {
  access_token: string;
  token_type: string;
  expires_in: number;
  expires_at: number;
  refresh_token: string;
  user: AuthUser;
};

export type AuthConfig = {
  url: string;
  publishableKey: string;
};

export type AuthEnvironment = {
  VITE_DAWQLY_AUTH_MODE?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  VITE_DAWQLY_GUEST_CHECKOUT?: string;
  VITE_DAWQLY_TURNSTILE_SITE_KEY?: string;
};

export type AuthStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type SignUpResult = {
  user: AuthUser;
  session: AuthSession | null;
  requiresEmailConfirmation: boolean;
};

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly code:
      "disabled" | "configuration" | "invalid" | "network" | "server" | "storage",
    public readonly status?: number,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

const SESSION_STORAGE_KEY = "dawqly-auth-session";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REFRESH_SKEW_SECONDS = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function getAuthConfig(
  env: AuthEnvironment,
  options: { isDev?: boolean } = {},
): AuthConfig | null {
  if (env.VITE_DAWQLY_AUTH_MODE?.trim().toLowerCase() !== "live") return null;

  const urlValue = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim() || "";
  if (!urlValue || !key || !isSupabasePublishableKey(key)) return null;
  const origin = getTrustedSupabaseOrigin(urlValue, { allowLoopback: options.isDev === true });
  if (!origin) return null;
  return { url: origin.origin, publishableKey: key };
}

function getAuthUrl(config: AuthConfig, path: string): string {
  const origin = getTrustedSupabaseOrigin(config.url, { allowLoopback: true });
  if (!origin || !isSupabasePublishableKey(config.publishableKey)) {
    throw new AuthError("Supabase Auth configuration is invalid.", "configuration");
  }
  return new URL(path, origin).toString();
}

function parseUser(value: unknown): AuthUser | null {
  if (!isRecord(value) || typeof value["id"] !== "string" || !UUID_PATTERN.test(value["id"])) {
    return null;
  }
  const user: AuthUser = { id: value["id"] };
  if (typeof value["email"] === "string") user.email = value["email"];
  if (typeof value["email_confirmed_at"] === "string" || value["email_confirmed_at"] === null) {
    user.email_confirmed_at = value["email_confirmed_at"];
  }
  if (isRecord(value["user_metadata"])) user.user_metadata = value["user_metadata"];
  if (typeof value["is_anonymous"] === "boolean") user.is_anonymous = value["is_anonymous"];
  return user;
}

function parseSession(value: unknown): AuthSession | null {
  if (!isRecord(value)) return null;
  const user = parseUser(value["user"]);
  const accessToken = value["access_token"];
  const refreshToken = value["refresh_token"];
  const expiresIn = value["expires_in"];
  if (
    !user ||
    typeof accessToken !== "string" ||
    accessToken.length < 20 ||
    !isAuthenticatedSupabaseUserToken(accessToken, user.id) ||
    typeof refreshToken !== "string" ||
    refreshToken.length < 20 ||
    typeof expiresIn !== "number" ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    return null;
  }

  const expiresAt =
    typeof value["expires_at"] === "number" && Number.isFinite(value["expires_at"])
      ? value["expires_at"]
      : Math.floor(Date.now() / 1000) + expiresIn;

  return {
    user,
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: expiresIn,
    expires_at: expiresAt,
    token_type: typeof value["token_type"] === "string" ? value["token_type"] : "bearer",
  };
}

function getApiError(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  for (const key of ["msg", "message", "error_description", "error"]) {
    const value = payload[key];
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 180);
  }
  return null;
}

async function authRequest(
  config: AuthConfig,
  path: string,
  body: Record<string, unknown>,
  fetcher: typeof fetch,
  accessToken?: string,
  method: "POST" | "PUT" = "POST",
): Promise<unknown> {
  const url = getAuthUrl(config, path);
  let response: Response;
  try {
    response = await fetcher(url, {
      method,
      headers: {
        apikey: config.publishableKey,
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AuthError("تعذر الاتصال بخدمة الحسابات. تحقق من الإنترنت وحاول مجددًا.", "network");
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message = getApiError(payload);
    const code = response.status === 400 || response.status === 422 ? "invalid" : "server";
    throw new AuthError(message || "تعذر إتمام العملية. حاول مجددًا.", code, response.status);
  }
  return payload;
}

function requireSession(value: unknown): AuthSession {
  const session = parseSession(value);
  if (!session) {
    throw new AuthError("استجابة تسجيل الدخول غير مكتملة. لم يتم حفظ الجلسة.", "server");
  }
  return session;
}

function validateEmail(email: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new AuthError("أدخل بريدًا إلكترونيًا صالحًا.", "invalid");
  }
  return normalizedEmail;
}

function validatePassword(password: string): string {
  if (password.length < 8 || password.length > 128) {
    throw new AuthError("يجب أن تتكون كلمة المرور من 8 إلى 128 حرفًا.", "invalid");
  }
  return password;
}

export function validateCredentials(
  email: string,
  password: string,
): {
  email: string;
  password: string;
} {
  return { email: validateEmail(email), password: validatePassword(password) };
}

/**
 * Request a Supabase password-recovery email. The endpoint intentionally
 * answers the same way for unknown addresses, so the caller can only show a
 * neutral confirmation message.
 */
export async function requestPasswordResetEmail(
  config: AuthConfig,
  email: string,
  options: { redirectTo?: string } = {},
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const normalizedEmail = validateEmail(email);
  let path = "/auth/v1/recover";
  const redirect = options.redirectTo?.trim();
  if (redirect) {
    const redirectUrl = getTrustedRecoveryRedirect(redirect);
    path += `?redirect_to=${encodeURIComponent(redirectUrl.toString())}`;
  }
  await authRequest(config, path, { email: normalizedEmail }, fetcher);
}

function getTrustedRecoveryRedirect(value: string): URL {
  try {
    const url = new URL(value);
    const https = url.protocol === "https:";
    const loopback =
      url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((!https && !loopback) || url.username || url.password || url.hash) {
      throw new Error("untrusted redirect");
    }
    return new URL(url.origin + url.pathname);
  } catch {
    throw new AuthError("عنوان العودة لإعادة تعيين كلمة المرور غير صالح.", "configuration");
  }
}

/**
 * Set a new password using the short-lived recovery access token that Supabase
 * returns in the email link fragment.
 */
export async function updatePasswordWithRecovery(
  config: AuthConfig,
  accessToken: string,
  password: string,
  fetcher: typeof fetch = fetch,
): Promise<AuthUser> {
  const validPassword = validatePassword(password);
  const token = accessToken.trim();
  const claims = token.length >= 20 ? decodeJwtClaims(token) : null;
  const subject = claims?.["sub"];
  if (typeof subject !== "string" || !isAuthenticatedSupabaseUserToken(token, subject)) {
    throw new AuthError(
      "رابط إعادة التعيين غير صالح أو منتهي الصلاحية. اطلب رابطًا جديدًا.",
      "invalid",
    );
  }
  const payload = await authRequest(
    config,
    "/auth/v1/user",
    { password: validPassword },
    fetcher,
    token,
    "PUT",
  );
  const user = parseUser(payload);
  if (!user) {
    throw new AuthError("لم يتمكن الخادم من تأكيد تحديث كلمة المرور.", "server");
  }
  return user;
}

/**
 * Parse the recovery session Supabase places in the URL fragment after the
 * user opens the emailed link: #access_token=...&refresh_token=...&type=recovery
 */
export function readPasswordRecoverySessionFromHash(
  hash: string,
  now = Date.now(),
): AuthSession | null {
  const raw = hash.startsWith("#") || hash.startsWith("?") ? hash.slice(1) : hash;
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  if (params.get("type") !== "recovery") return null;
  const accessToken = params.get("access_token") ?? "";
  const refreshToken = params.get("refresh_token") ?? "";
  const expiresIn = Number(params.get("expires_in"));
  if (
    accessToken.length < 20 ||
    refreshToken.length < 20 ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    return null;
  }
  const claims = decodeJwtClaims(accessToken);
  const userId = claims?.["sub"];
  if (
    typeof userId !== "string" ||
    !UUID_PATTERN.test(userId) ||
    !isAuthenticatedSupabaseUserToken(accessToken, userId)
  ) {
    return null;
  }
  const user: AuthUser = { id: userId };
  if (typeof claims?.["email"] === "string") user.email = claims["email"];
  const expiresAtParam = Number(params.get("expires_at"));
  return {
    user,
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: params.get("token_type") || "bearer",
    expires_in: expiresIn,
    expires_at:
      Number.isFinite(expiresAtParam) && expiresAtParam > 0
        ? expiresAtParam
        : Math.floor(now / 1000) + expiresIn,
  };
}

export async function signInWithPassword(
  config: AuthConfig,
  email: string,
  password: string,
  fetcher: typeof fetch = fetch,
): Promise<AuthSession> {
  const credentials = validateCredentials(email, password);
  const payload = await authRequest(
    config,
    "/auth/v1/token?grant_type=password",
    credentials,
    fetcher,
  );
  return requireSession(payload);
}

/**
 * Guest sign-in uses Supabase Anonymous Auth, not the public anon API role.
 * A verified Cloudflare Turnstile token is required for every new guest session.
 */
export async function signInAnonymously(
  config: AuthConfig,
  captchaToken: string,
  fetcher: typeof fetch = fetch,
): Promise<AuthSession> {
  const token = captchaToken.trim();
  if (token.length < 1 || token.length > 4096) {
    throw new AuthError("أكمل اختبار التحقق قبل المتابعة كضيف.", "invalid");
  }

  const payload = await authRequest(
    config,
    "/auth/v1/signup",
    {
      data: {},
      gotrue_meta_security: { captcha_token: token },
    },
    fetcher,
  );
  const session = requireSession(payload);
  if (session.user.is_anonymous !== true) {
    throw new AuthError("لم يؤكد الخادم إنشاء جلسة ضيف. لم يتم حفظ الجلسة.", "server");
  }
  return session;
}

export function isGuestCheckoutEnabled(
  env: Pick<AuthEnvironment, "VITE_DAWQLY_GUEST_CHECKOUT" | "VITE_DAWQLY_TURNSTILE_SITE_KEY">,
): boolean {
  const siteKey = env.VITE_DAWQLY_TURNSTILE_SITE_KEY?.trim() ?? "";
  return (
    env.VITE_DAWQLY_GUEST_CHECKOUT?.trim().toLowerCase() === "true" &&
    siteKey.length >= 16 &&
    siteKey.length <= 128 &&
    !/\s/.test(siteKey)
  );
}

export async function signUpWithEmail(
  config: AuthConfig,
  input: { email: string; password: string; displayName: string; emailRedirectTo?: string },
  fetcher: typeof fetch = fetch,
): Promise<SignUpResult> {
  const credentials = validateCredentials(input.email, input.password);
  const displayName = input.displayName.trim();
  if (displayName.length === 0 || displayName.length > 160) {
    throw new AuthError("أدخل اسمًا من حرف واحد إلى 160 حرفًا.", "invalid");
  }

  const path = input.emailRedirectTo
    ? `/auth/v1/signup?redirect_to=${encodeURIComponent(input.emailRedirectTo)}`
    : "/auth/v1/signup";
  const payload = await authRequest(
    config,
    path,
    { ...credentials, data: { display_name: displayName } },
    fetcher,
  );
  if (!isRecord(payload)) {
    throw new AuthError("استجابة إنشاء الحساب غير صالحة.", "server");
  }

  const user = parseUser(payload["user"] ?? payload);
  if (!user) throw new AuthError("لم يتمكن الخادم من تأكيد الحساب.", "server");
  const session = parseSession(payload["session"] ?? payload);
  return { user, session, requiresEmailConfirmation: session === null };
}

export async function refreshAuthSession(
  config: AuthConfig,
  refreshToken: string,
  fetcher: typeof fetch = fetch,
): Promise<AuthSession> {
  if (refreshToken.trim().length < 20) {
    throw new AuthError("انتهت صلاحية الجلسة. سجل الدخول مجددًا.", "invalid");
  }
  const payload = await authRequest(
    config,
    "/auth/v1/token?grant_type=refresh_token",
    { refresh_token: refreshToken },
    fetcher,
  );
  return requireSession(payload);
}

export async function signOutFromAuth(
  config: AuthConfig,
  accessToken: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  await authRequest(config, "/auth/v1/logout", {}, fetcher, accessToken);
}

export function isSessionExpiring(session: AuthSession, now = Date.now()): boolean {
  return session.expires_at * 1000 - now <= REFRESH_SKEW_SECONDS * 1000;
}

export function getBrowserAuthStorage(): AuthStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readStoredAuthSession(storage: AuthStorage | null): AuthSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = parseSession(JSON.parse(raw));
    if (!session) storage.removeItem(SESSION_STORAGE_KEY);
    return session;
  } catch {
    try {
      storage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Storage can be disabled or full; keep the UI in a signed-out state.
    }
    return null;
  }
}

export function writeStoredAuthSession(storage: AuthStorage | null, session: AuthSession): void {
  if (!storage) {
    throw new AuthError(
      "تعذر حفظ الجلسة في هذا المتصفح. فعّل تخزين الجلسة ثم أعد المحاولة.",
      "storage",
    );
  }
  try {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    throw new AuthError("تعذر حفظ الجلسة في هذا المتصفح. تحقق من إعدادات التخزين.", "storage");
  }
}

export function clearStoredAuthSession(storage: AuthStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Clearing a blocked browser store must not crash logout.
  }
}
