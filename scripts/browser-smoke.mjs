import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, normalize, resolve } from "node:path";
import { readFile, stat } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const outputDirectory = resolve(".output");
const publicDirectory = resolve(outputDirectory, "public");
const serverEntry = resolve(outputDirectory, "server/index.mjs");
const packageRoot = process.env.PLAYWRIGHT_PACKAGE_ROOT;

if (!packageRoot) {
  throw new Error(
    "PLAYWRIGHT_PACKAGE_ROOT must point to the isolated Playwright node_modules directory.",
  );
}

const require = createRequire(resolve(packageRoot, "package.json"));
const { chromium } = require("playwright");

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
    relativePath = normalize(
      decodeURIComponent(url.pathname.startsWith("/") ? url.pathname.slice(1) : url.pathname),
    );
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const filePath = resolve(publicDirectory, relativePath);
  if (!filePath.startsWith(`${publicDirectory}/`)) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const info = await stat(filePath);
    if (!info.isFile()) return new Response("Not found", { status: 404 });
    return new Response(await readFile(filePath), {
      headers: { "content-type": mimeTypes[extname(filePath)] ?? "application/octet-stream" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

async function readRequestBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

async function startWorkerServer() {
  await Promise.all([stat(serverEntry), stat(publicDirectory)]);
  const workerModule = await import(pathToFileURL(serverEntry).href);
  const worker = workerModule.default;
  assert.equal(typeof worker?.fetch, "function", "Generated Worker must export fetch.");

  const context = {
    waitUntil(promise) {
      Promise.resolve(promise).catch(() => {});
    },
  };
  const env = { ASSETS: { fetch: serveStaticAsset } };

  const server = createServer(async (incoming, outgoing) => {
    try {
      const method = incoming.method ?? "GET";
      const body =
        method === "GET" || method === "HEAD" ? undefined : await readRequestBody(incoming);
      const requestHeaders = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (
          value === undefined ||
          ["connection", "content-length", "host", "keep-alive", "transfer-encoding"].includes(
            name.toLowerCase(),
          )
        ) {
          continue;
        }
        requestHeaders.set(name, Array.isArray(value) ? value.join(", ") : value);
      }
      const request = new Request(`https://dawqly-browser-smoke.invalid${incoming.url ?? "/"}`, {
        method,
        headers: requestHeaders,
        ...(body ? { body, duplex: "half" } : {}),
      });
      const response = await worker.fetch(request, env, context);
      const responseBody = Buffer.from(await response.arrayBuffer());
      const headers = Object.fromEntries(response.headers.entries());
      outgoing.writeHead(response.status, headers);
      outgoing.end(method === "HEAD" ? undefined : responseBody);
    } catch (error) {
      outgoing.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      outgoing.end(error instanceof Error ? error.message : "Worker request failed");
    }
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(4173, "127.0.0.1", resolveListen);
  });
  return { server, origin: "http://127.0.0.1:4173" };
}

async function navigateAndWaitForHydration(page, url) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.documentElement.dataset["dawqlyHydrated"] === "true",
    null,
    { timeout: 10_000 },
  );
  return response;
}

async function expectVisible(locator, message) {
  await locator.waitFor({ state: "visible", timeout: 10_000 }).catch((error) => {
    throw new Error(`${message}: ${error.message}`);
  });
}

async function auditRouteControls(page, origin, route) {
  const controls = await page.evaluate(() => {
    function isVisible(element) {
      const style = window.getComputedStyle(element);
      return (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        element.getClientRects().length > 0
      );
    }

    function accessibleName(element) {
      const ariaLabel = element.getAttribute("aria-label")?.trim();
      if (ariaLabel) return ariaLabel;
      const title = element.getAttribute("title")?.trim();
      if (title) return title;
      const imageText = [...element.querySelectorAll("img[alt]")]
        .map((image) => image.getAttribute("alt")?.trim() ?? "")
        .filter(Boolean)
        .join(" ");
      return element.textContent?.trim() || imageText;
    }

    const links = [...document.querySelectorAll("a")].filter(isVisible).map((link) => ({
      href: link.getAttribute("href") ?? "",
      name: accessibleName(link),
    }));
    const buttons = [...document.querySelectorAll('button, [role="button"]')]
      .filter(isVisible)
      .map((button) => ({
        name: accessibleName(button),
        disabled:
          button instanceof HTMLButtonElement
            ? button.disabled
            : button.getAttribute("aria-disabled") === "true",
      }));

    return { links, buttons };
  });

  const unnamedLinks = controls.links.filter((link) => !link.href.trim() || !link.name?.trim());
  const unnamedButtons = controls.buttons.filter((button) => !button.name?.trim());

  assert.deepEqual(
    unnamedLinks,
    [],
    `Visible links on ${route} must have a destination and accessible name.`,
  );
  assert.deepEqual(unnamedButtons, [], `Visible buttons on ${route} must have an accessible name.`);

  for (const link of controls.links) {
    let destination;
    try {
      destination = new URL(link.href, origin);
    } catch {
      throw new Error(`Invalid link destination on ${route}: ${link.href}`);
    }
    if (destination.origin !== origin) continue;
    const response = await page.request.get(destination.toString());
    assert.equal(
      response.status(),
      200,
      `Internal link ${link.href} from ${route} must resolve to a page or anchor target.`,
    );
  }
}

async function main() {
  const { server, origin } = await startWorkerServer();
  const browser = await chromium.launch({ headless: true });
  const runtimeErrors = [];
  const failedSameOriginRequests = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1365, height: 900 },
      locale: "ar",
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("response", (response) => {
      if (response.url().startsWith(origin) && response.status() >= 500) {
        failedSameOriginRequests.push(`${response.status()} ${response.url()}`);
      }
    });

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
      const response = await navigateAndWaitForHydration(page, `${origin}${route}`);
      assert.equal(response?.status(), 200, `${route} must return HTTP 200.`);
      await expectVisible(page.locator("main h1").first(), `${route} must render its page heading`);
      await auditRouteControls(page, origin, route);
      console.log(`PASS route renders and controls audit: ${route}`);
    }

    const missingRoute = await page.goto(`${origin}/__dawqly_browser_missing_route__`, {
      waitUntil: "domcontentloaded",
    });
    assert.equal(missingRoute?.status(), 404, "Unknown route must return HTTP 404.");
    await expectVisible(page.getByText("404", { exact: true }), "404 route must show recovery");
    await page.getByRole("link", { name: /Go home|العودة للرئيسية/ }).click();
    await expectVisible(page.locator("main h1").first(), "404 recovery link must return home");
    console.log("PASS unknown route and 404 recovery link");

    await navigateAndWaitForHydration(page, `${origin}/restaurants/ajeena`);
    await page.getByRole("button", { name: "تخصيص تجريبي" }).first().click();
    const dialog = page.getByRole("dialog");
    await expectVisible(dialog, "Meal customizer must open");
    const modifiers = dialog.locator("fieldset button[aria-pressed]");
    assert.equal(
      await modifiers.count(),
      3,
      "Garden pizza must expose all three sample modifiers.",
    );
    const modifier = modifiers.nth(0);
    await expectVisible(modifier, "Meal customizer must expose the first selectable option");
    await modifier.click();
    await page.waitForFunction(
      () => document.querySelector('[role="dialog"] fieldset button[aria-pressed="true"]') !== null,
    );
    assert.equal(
      await modifier.getAttribute("aria-pressed"),
      "true",
      "Modifier selection must toggle on.",
    );
    await dialog.getByRole("button", { name: "حفظ العرض التجريبي" }).click();
    await dialog.waitFor({ state: "hidden", timeout: 10_000 });
    await expectVisible(
      page.getByRole("status"),
      "Saving a demo customization must announce its result",
    );
    const savedDemoCart = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("dawqly-cart-draft") ?? '{"lines":[]}'),
    );
    assert.deepEqual(
      savedDemoCart.lines[0]?.selectedModifiers,
      ["No olives"],
      "Selected modifier must persist to the local demo cart.",
    );
    console.log("PASS meal customization opens, selects an option and saves");

    await navigateAndWaitForHydration(page, `${origin}/cart`);
    await expectVisible(
      page.getByRole("heading", { name: "سلتك التجريبية" }),
      "Saved demo cart must render",
    );
    const itemCard = page.locator("article").first();
    await expectVisible(itemCard, "Saved meal must appear in the cart");
    await itemCard.getByRole("button", { name: /زيادة كمية/ }).click();
    await expectVisible(itemCard.getByText("2", { exact: true }), "Cart quantity must increase");
    await itemCard.getByRole("button", { name: /تقليل كمية/ }).click();
    await expectVisible(itemCard.getByText("1", { exact: true }), "Cart quantity must decrease");
    await itemCard.getByRole("button", { name: /حذف/ }).click();
    await expectVisible(
      page.getByText("السلة فارغة"),
      "Removing the cart line must empty the cart",
    );
    console.log("PASS cart quantity, removal and persisted draft controls");

    await navigateAndWaitForHydration(page, `${origin}/restaurants`);
    const categoryButton = page.getByRole("button", { name: "بيتزا", exact: true });
    await categoryButton.click();
    assert.match(
      page.url(),
      /category=pizza/,
      "Category filter must update the route search state.",
    );
    console.log("PASS restaurant category filters update route state");

    await navigateAndWaitForHydration(page, origin);
    await page.getByRole("button", { name: "تسجيل الدخول" }).first().click();
    const accountDialog = page.getByRole("dialog");
    await expectVisible(accountDialog, "Account button must open the account dialog");
    const accountGate = accountDialog.getByRole("status");
    await expectVisible(accountGate, "Disabled Auth must explain the account gate");
    assert.match(
      await accountGate.innerText(),
      /خدمة الحسابات غير مفعّلة/,
      "The demo runtime must explain that account services are disabled.",
    );
    await page.keyboard.press("Escape");
    await accountDialog.waitFor({ state: "hidden", timeout: 10_000 });
    console.log("PASS account dialog opens, explains the disabled Auth gate and closes");

    const locationSelector = page.getByRole("combobox", { name: "الموقع" }).first();
    await locationSelector.selectOption("north-gaza");
    await page.waitForFunction(() => localStorage.getItem("dawqly-location") === "north-gaza");
    await navigateAndWaitForHydration(page, `${origin}/restaurants`);
    await locationSelector.selectOption("rafah");
    await page.waitForFunction(() => localStorage.getItem("dawqly-location") === "rafah");
    await locationSelector.selectOption("north-gaza");
    await page.waitForFunction(() => localStorage.getItem("dawqly-location") === "north-gaza");
    const restaurantSearch = page.getByRole("searchbox", {
      name: "ابحث في المطاعم والأطباق التجريبية",
    });
    await restaurantSearch.fill("بيتزا الحديقة");
    assert.equal(await restaurantSearch.inputValue(), "بيتزا الحديقة");
    await page.getByRole("button", { name: "بحث", exact: true }).click();
    await page.waitForFunction(
      () => new URL(window.location.href).searchParams.get("q") === "بيتزا الحديقة",
      { timeout: 10_000 },
    );
    await expectVisible(
      page.getByText("عجينة", { exact: true }),
      "Arabic dish search must return the restaurant that serves the dish.",
    );
    console.log("PASS Arabic dish search finds the correct restaurant and updates URL state");

    await locationSelector.selectOption("rafah");
    await page.waitForFunction(() => localStorage.getItem("dawqly-location") === "rafah");
    await expectVisible(
      page.getByText("لا توجد نتائج بهذا البحث"),
      "Changing service area must filter out restaurants outside that area.",
    );
    await page.getByRole("button", { name: "مسح البحث والتصفية" }).click();
    await page.waitForFunction(() => {
      const search = new URLSearchParams(window.location.search);
      return !search.has("q") && !search.has("category");
    });
    await locationSelector.selectOption("north-gaza");
    await page.waitForFunction(() => localStorage.getItem("dawqly-location") === "north-gaza");
    console.log("PASS location selection persists, filters service area and clears search filters");

    await navigateAndWaitForHydration(page, `${origin}/how-it-works`);
    await page.locator("footer").getByRole("link", { name: "للمطاعم" }).click();
    await page.waitForFunction(() => window.location.hash === "#partner");
    await expectVisible(
      page.locator("#partner"),
      "Footer restaurant-partner link must navigate to the partner section.",
    );
    console.log("PASS footer links navigate to real page sections");

    await page.setViewportSize({ width: 390, height: 844 });
    await navigateAndWaitForHydration(page, origin);
    const mobileMenuButton = page.locator('button[aria-controls="mobile-navigation"]');
    await mobileMenuButton.click();
    assert.equal(await mobileMenuButton.getAttribute("aria-expanded"), "true");
    await expectVisible(page.locator("#mobile-navigation nav"), "Mobile navigation must open");
    await page.keyboard.press("Escape");
    assert.equal(await mobileMenuButton.getAttribute("aria-expanded"), "false");
    assert.equal(
      await mobileMenuButton.evaluate((element) => element === document.activeElement),
      true,
      "Escape must close the mobile menu and restore focus",
    );
    console.log("PASS mobile navigation opens, closes and restores focus");

    const languageButton = page.locator('button[aria-label="Switch to English"]:visible').first();
    await languageButton.click();
    await page.waitForFunction(() => document.documentElement.lang === "en");
    assert.equal(await page.locator("html").getAttribute("dir"), "ltr");
    await page.locator('button[aria-label="التبديل إلى العربية"]:visible').first().click();
    await page.waitForFunction(() => document.documentElement.lang === "ar");
    assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
    console.log("PASS Arabic RTL and English LTR language switching");

    await navigateAndWaitForHydration(page, `${origin}/orders`);
    await expectVisible(
      page.getByText("سجل الطلبات غير مفعّل حالياً"),
      "Order history must fail closed in demo build",
    );
    await navigateAndWaitForHydration(page, `${origin}/restaurant-dashboard`);
    await expectVisible(
      page.getByText(/تسجيل الدخول غير مفعّل|سجّل الدخول/),
      "Restaurant workspace must explain the sign-in gate",
    );
    await navigateAndWaitForHydration(page, `${origin}/platform-admin`);
    await expectVisible(
      page.getByText(/مسؤولي المنصة فقط/),
      "Platform administration must deny untrusted visitors",
    );
    console.log("PASS protected operations pages remain gated and explain access requirements");

    assert.deepEqual(runtimeErrors, [], `Browser runtime errors: ${runtimeErrors.join(" | ")}`);
    assert.deepEqual(
      failedSameOriginRequests,
      [],
      `Same-origin requests failed: ${failedSameOriginRequests.join(" | ")}`,
    );
    console.log(
      "Browser smoke passed: 8 routes, 404 recovery, menu customization, cart mutations, category filtering, mobile navigation, bilingual direction and protected-page gates.",
    );
  } finally {
    await browser.close();
    await new Promise((resolveClose) => server.close(resolveClose));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
