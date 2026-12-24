import { readFile, stat } from "node:fs/promises";
import { extname, normalize, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const outputDirectory = resolve(".output");
const publicDirectory = resolve(outputDirectory, "public");
const serverEntry = resolve(outputDirectory, "server/index.mjs");

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/vnd.microsoft.icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

async function serveStaticAsset(request) {
  const url = new URL(request.url);
  let relativePath;

  try {
    relativePath = normalize(decodeURIComponent(url.pathname).replace(/^\/+/, ""));
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const filePath = resolve(publicDirectory, relativePath);
  if (!filePath.startsWith(\`\${publicDirectory}/\`)) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const info = await stat(filePath);
    if (!info.isFile()) return new Response("Not found", { status: 404 });
    return new Response(await readFile(filePath), {
      headers: {
        "content-type": mimeTypes[extname(filePath)] ?? "application/octet-stream",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

async function main() {
  await Promise.all([stat(serverEntry), stat(publicDirectory)]);

  const workerModule = await import(pathToFileURL(serverEntry).href);
  const worker = workerModule.default;
  if (typeof worker?.fetch !== "function") {
    throw new Error("Generated Worker does not export a fetch handler.");
  }

  const context = {
    waitUntil(promise) {
      Promise.resolve(promise).catch(() => {});
    },
  };
  const env = {
    ASSETS: {
      fetch: serveStaticAsset,
    },
  };

  async function request(path, expectedStatus, expectHtml = false) {
    const response = await worker.fetch(
      new Request(\`https://dawqly-preview-smoke.invalid\${path}\`, {
        headers: { accept: "text/html" },
      }),
      env,
      context,
    );
    const body = await response.text();
    if (response.status !== expectedStatus) {
      throw new Error(\`\${path}: expected HTTP \${expectedStatus}, received \${response.status}.\`);
    }
    if (!body.length) throw new Error(\`\${path}: response body is empty.\`);
    const contentType = response.headers.get("content-type") ?? "";
    if (expectHtml && !contentType.includes("text/html")) {
      throw new Error(\`\${path}: expected HTML, received \${contentType}.\`);
    }
    return { response, body, contentType };
  }

  const routes = [
    "/",
    "/restaurants",
    "/restaurants/ajeena",
    "/cart",
    "/orders",
    "/restaurant-dashboard",
    "/platform-admin",
    "/how-it-works",
  ];

  for (const route of routes) {
    const { response } = await request(route, 200, true);
    const requiredHeaders = [
      ["content-security-policy", "default-src 'self'"],
      ["x-content-type-options", "nosniff"],
      ["x-frame-options", "DENY"],
      ["referrer-policy", "strict-origin-when-cross-origin"],
      ["strict-transport-security", "max-age=63072000"],
    ];
    for (const [name, value] of requiredHeaders) {
      if (!(response.headers.get(name) ?? "").includes(value)) {
        throw new Error(\`\${route}: missing or incorrect \${name} header.\`);
      }
    }
  }

  const home = await request("/", 200, true);
  const assets = new Set(
    [...home.body.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)].map(
      (match) => match[1],
    ),
  );
  if (assets.size === 0) throw new Error("The home page did not reference any built assets.");

  let javascriptAssets = 0;
  let stylesheetAssets = 0;
  for (const asset of assets) {
    const result = await request(asset, 200);
    if (asset.endsWith(".js")) javascriptAssets += 1;
    if (asset.endsWith(".css")) stylesheetAssets += 1;
    if (result.contentType.includes("text/html")) {
      throw new Error(\`\${asset}: an asset request returned HTML.\`);
    }
  }
  if (javascriptAssets === 0 || stylesheetAssets === 0) {
    throw new Error("The home page must reference at least one JavaScript and one CSS asset.");
  }

  const publicAssets = [
    "/manifest.webmanifest",
    "/sw.js",
    "/offline.html",
    "/favicon.svg",
    "/favicon.ico",
    "/pwa-icon.svg",
  ];
  for (const asset of publicAssets) await request(asset, 200);
  JSON.parse(await readFile(resolve(publicDirectory, "manifest.webmanifest"), "utf8"));

  const staticHeaders = await readFile(resolve(publicDirectory, "_headers"), "utf8");
  const staticCsp = staticHeaders.match(/Content-Security-Policy:\s*([^\r\n]+)/i)?.[1] ?? "";
  if (!staticCsp.includes("connect-src 'self'")) {
    throw new Error("Static asset CSP must retain same-origin connect-src.");
  }
  if (/https:\/\/[^ ;]+\.supabase\.co/i.test(staticCsp)) {
    throw new Error("Static asset CSP must not hard-code any Supabase project origin.");
  }

  await request("/__dawqly_missing_route_smoke_test__", 404, true);

  console.log(
    \`Cloudflare Worker smoke test passed: \${routes.length} SSR routes, \${assets.size} referenced assets, \${publicAssets.length} PWA/static assets, 404 boundary and security headers.\`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
