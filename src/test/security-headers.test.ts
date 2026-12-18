import { describe, expect, it } from "vitest";

import { getSecurityHeaders, withSecurityHeaders } from "@/lib/security-headers";

function directives(policy: string): Record<string, string> {
  return Object.fromEntries(
    policy.split(";").map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name ?? "", values.join(" ")];
    }),
  );
}

describe("security headers", () => {
  it("sets a strict production CSP without eval and allows the current asset origins", () => {
    const headers = getSecurityHeaders();
    const csp = directives(headers["content-security-policy"] ?? "");

    expect(csp["default-src"]).toBe("'self'");
    expect(csp["base-uri"]).toBe("'self'");
    expect(csp["form-action"]).toBe("'self'");
    expect(csp["frame-ancestors"]).toBe("'none'");
    expect(csp["object-src"]).toBe("'none'");
    expect(csp["script-src"]).toBe("'self' 'unsafe-inline'");
    expect(csp["connect-src"]).toBe("'self'");
    expect(csp["img-src"]).toContain("https://images.unsplash.com");
    expect(csp["style-src"]).toContain("https://fonts.googleapis.com");
    expect(csp["font-src"]).toContain("https://fonts.gstatic.com");
  });

  it("sets baseline browser hardening headers and HSTS in production", () => {
    const headers = getSecurityHeaders();

    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["permissions-policy"]).toContain("microphone=()");
    expect(headers["permissions-policy"]).toContain("geolocation=()");
    expect(headers["permissions-policy"]).toContain("payment=()");
    expect(headers["strict-transport-security"]).toBe("max-age=63072000; includeSubDomains");
  });

  it("relaxes CSP only for dev HMR and omits HSTS in dev", () => {
    const headers = getSecurityHeaders({ isDev: true });
    const csp = directives(headers["content-security-policy"] ?? "");

    expect(csp["script-src"]).toContain("'unsafe-eval'");
    expect(csp["connect-src"]).toContain("ws:");
    expect(csp["frame-ancestors"]).toBe("'none'");
    expect(headers["strict-transport-security"]).toBeUndefined();
  });

  it("applies headers to a response without changing status, content type or body", async () => {
    const original = new Response("<html>ok</html>", {
      status: 201,
      statusText: "Created",
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy": "default-src *",
      },
    });

    const hardened = withSecurityHeaders(original);

    expect(hardened.status).toBe(201);
    expect(hardened.statusText).toBe("Created");
    expect(hardened.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(hardened.headers.get("content-security-policy")).toBe(
      getSecurityHeaders()["content-security-policy"],
    );
    expect(hardened.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await hardened.text()).toBe("<html>ok</html>");
    expect(original.headers.get("x-content-type-options")).toBeNull();
  });

  it("also hardens error and not-found responses", async () => {
    const notFound = new Response("missing", { status: 404 });
    const hardened = withSecurityHeaders(notFound);

    expect(hardened.status).toBe(404);
    expect(hardened.headers.get("content-security-policy")).toBe(
      getSecurityHeaders()["content-security-policy"],
    );
    expect(await hardened.text()).toBe("missing");
  });
});
