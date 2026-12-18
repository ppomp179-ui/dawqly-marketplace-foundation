export type SecurityHeaderOptions = {
  /** Dev mode relaxes CSP only for Vite HMR (websocket and eval). Never use in production. */
  isDev?: boolean;
};

const COMMON_DIRECTIVES = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "img-src 'self' data: https://images.unsplash.com",
  "font-src 'self' https://fonts.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
];

// TanStack Start emits inline hydration scripts without a nonce, so script-src
// keeps 'unsafe-inline'. No eval is allowed in production.
const PRODUCTION_CSP = [
  ...COMMON_DIRECTIVES,
  "script-src 'self' 'unsafe-inline'",
  "connect-src 'self'",
].join("; ");

const DEV_CSP = [
  ...COMMON_DIRECTIVES,
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "connect-src 'self' ws: wss:",
].join("; ");

const BASE_HEADERS: Record<string, string> = {
  "cross-origin-opener-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

export function getSecurityHeaders(options: SecurityHeaderOptions = {}): Record<string, string> {
  const isDev = options.isDev === true;
  const headers: Record<string, string> = {
    ...BASE_HEADERS,
    "content-security-policy": isDev ? DEV_CSP : PRODUCTION_CSP,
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
