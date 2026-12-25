export type SecurityHeaderOptions = {
  /** Dev mode relaxes CSP only for Vite HMR (websocket and eval). Never use in production. */
  isDev?: boolean;
  /** The configured Supabase project URL; its validated origin is added only to required browser resource directives. */
  supabaseUrl?: string;
};

const COMMON_DIRECTIVES = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "font-src 'self' https://fonts.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
];

// TanStack Start emits inline hydration scripts without a nonce, so script-src
// keeps 'unsafe-inline'. No eval is allowed in production.
function getSupabaseConnectOrigin(
  supabaseUrl: string | undefined,
  isDev: boolean,
): string | undefined {
  if (!supabaseUrl) return undefined;

  try {
    const url = new URL(supabaseUrl);
    const isSupabaseHttps = url.protocol === "https:" && url.hostname.endsWith(".supabase.co");
    const isLocalDevHttp =
      isDev &&
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

    if (!isSupabaseHttps && !isLocalDevHttp) return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

function getSupabaseResourceOrigin(
  options: SecurityHeaderOptions,
  isDev: boolean,
): string | undefined {
  return getSupabaseConnectOrigin(options.supabaseUrl, isDev);
}

function getConnectSources(options: SecurityHeaderOptions, isDev: boolean): string {
  const supabaseOrigin = getSupabaseResourceOrigin(options, isDev);
  return [
    "'self'",
    ...(supabaseOrigin ? [supabaseOrigin] : []),
    ...(isDev ? ["ws:", "wss:"] : []),
  ].join(" ");
}

/**
 * Public catalogue images are served from this project's Supabase Storage origin.
 * Reuse the same strict origin validation as connect-src; never allow a caller-supplied
 * path, query, arbitrary hostname or insecure remote origin through CSP.
 */
function getImageSources(options: SecurityHeaderOptions, isDev: boolean): string {
  const supabaseOrigin = getSupabaseResourceOrigin(options, isDev);
  return [
    "'self'",
    "data:",
    "https://images.unsplash.com",
    ...(supabaseOrigin ? [supabaseOrigin] : []),
  ].join(" ");
}

const BASE_HEADERS: Record<string, string> = {
  "cross-origin-opener-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

export function getSecurityHeaders(options: SecurityHeaderOptions = {}): Record<string, string> {
  const isDev = options.isDev === true;
  const csp = [
    ...COMMON_DIRECTIVES,
    `img-src ${getImageSources(options, isDev)}`,
    isDev
      ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com"
      : "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
    "frame-src 'self' https://challenges.cloudflare.com",
    `connect-src ${getConnectSources(options, isDev)}`,
  ].join("; ");
  const headers: Record<string, string> = {
    ...BASE_HEADERS,
    "content-security-policy": csp,
  };
  if (!isDev) {
    headers["strict-transport-security"] = "max-age=63072000; includeSubDomains";
  }
  return headers;
}

/** Returns a new Response with security headers set on every response. */
export function withSecurityHeaders(
  response: Response,
  options: SecurityHeaderOptions = {},
): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(getSecurityHeaders(options))) {
    headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
