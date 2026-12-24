#!/usr/bin/env node
// Real local Supabase-equivalent HTTP integration test.
// Uses real GoTrue signup/token JWTs, real PostgREST RPC/REST calls, and a
// disposable PostgreSQL database seeded with synthetic tenants only.
// Required env: SUPABASE_URL, SUPABASE_ANON_KEY, DB_URL.
// Optional env: PSQL (default "psql"), RUN_ID (for unique synthetic emails).
// Never run against production. No tokens are printed.

import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const API_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const ANON_KEY = process.env.SUPABASE_ANON_KEY || "";
const DB_URL = process.env.DB_URL || "";
const PSQL = process.env.PSQL || "psql";
const RUN_ID = process.env.RUN_ID || `${Date.now()}`;
const SEED_SQL = join(dirname(fileURLToPath(import.meta.url)), "supabase-local-http-seed.sql");

if (!API_URL || !ANON_KEY || !DB_URL) {
  console.error("Missing SUPABASE_URL, SUPABASE_ANON_KEY or DB_URL.");
  process.exit(2);
}

const IDS = {
  restaurantA: "a1000000-0000-4000-8000-000000000001",
  branchA: "a2000000-0000-4000-8000-000000000001",
  zoneA: "a4000000-0000-4000-8000-000000000001",
  itemA: "a5000000-0000-4000-8000-000000000001",
  optionA: "a7000000-0000-4000-8000-000000000001",
  restaurantB: "b1000000-0000-4000-8000-000000000001",
  branchB: "b2000000-0000-4000-8000-000000000001",
  zoneB: "b4000000-0000-4000-8000-000000000001",
  itemB: "b5000000-0000-4000-8000-000000000001",
};

let passed = 0;
function pass(name, detail = "") {
  passed += 1;
  console.log(`PASS ${passed}: ${name}${detail ? ` (${detail})` : ""}`);
}
function fail(name, detail) {
  console.error(`FAIL: ${name}: ${detail}`);
  // Also emit a GitHub annotation so CI exposes the first failure without raw logs.
  console.error(`::error::${`${name}: ${detail}`.replace(/\r?\n/g, " ").slice(0, 800)}`);
  process.exitCode = 1;
  throw new Error(`${name}: ${detail}`);
}
function assert(condition, name, detail = "") {
  if (!condition) fail(name, detail || "assertion failed");
  pass(name, detail);
}

function psql(sql, extraArgs = []) {
  const r = spawnSync(
    PSQL,
    [DB_URL, "-X", "-qAt", "-v", "ON_ERROR_STOP=1", ...extraArgs, "-c", sql],
    {
      encoding: "utf8",
    },
  );
  if (r.status !== 0) {
    fail("psql query", (r.stderr || r.stdout || "psql failed").trim());
  }
  return (r.stdout || "").trim();
}

function seed(vars) {
  const args = [DB_URL, "-X", "-v", "ON_ERROR_STOP=1"];
  for (const [k, v] of Object.entries(vars)) args.push("-v", `${k}=${v}`);
  args.push("-f", SEED_SQL);
  const r = spawnSync(PSQL, args, { encoding: "utf8" });
  if (r.status !== 0) fail("seed SQL", (r.stderr || r.stdout || "seed failed").trim());
  pass("synthetic seed applied through psql");
}

async function http(path, { method = "GET", token, body, headers = {} } = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${token || ANON_KEY}`,
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Non-JSON error body.
  }
  return { status: response.status, text, json };
}

function rpc(name, token, payload) {
  return http(`/rest/v1/rpc/${name}`, { method: "POST", token, body: payload });
}

async function signupAndLogin(label) {
  const email = `http-${label}-${RUN_ID}@example.invalid`;
  const password = `Synthetic-${RUN_ID}-${label}-pass`;
  const signup = await http("/auth/v1/signup", {
    method: "POST",
    token: ANON_KEY,
    body: { email, password, data: { display_name: `HTTP ${label}` } },
  });
  if (signup.status >= 400 || !signup.json?.user?.id) {
    fail(
      `signup ${label}`,
      `status ${signup.status} ${signup.json?.error_code || ""} ${signup.json?.msg || ""}`.trim(),
    );
  }
  let accessToken = signup.json.access_token;
  if (!accessToken) {
    const login = await http("/auth/v1/token?grant_type=password", {
      method: "POST",
      token: ANON_KEY,
      body: { email, password },
    });
    if (login.status >= 400 || !login.json?.access_token) {
      fail(`token ${label}`, `status ${login.status}`);
    }
    accessToken = login.json.access_token;
  }
  const claims = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString("utf8"));
  if (claims.role !== "authenticated" || claims.sub !== signup.json.user.id) {
    fail(`JWT claims ${label}`, `role=${claims.role} sub=${claims.sub}`);
  }
  const profile = await http(
    `/rest/v1/profiles?select=user_id,display_name,preferred_locale&user_id=eq.${signup.json.user.id}`,
    { token: accessToken },
  );
  assert(
    profile.status === 200 &&
      Array.isArray(profile.json) &&
      profile.json.length === 1 &&
      profile.json[0]?.user_id === signup.json.user.id &&
      profile.json[0]?.display_name === `HTTP ${label}` &&
      profile.json[0]?.preferred_locale === "ar",
    `Auth signup ${label} automatically creates its own default profile`,
    `HTTP ${profile.status}`,
  );
  return { email, userId: signup.json.user.id, token: accessToken };
}

const payloadA = (overrides = {}) => ({
  p_restaurant_id: IDS.restaurantA,
  p_branch_id: IDS.branchA,
  p_delivery_zone_id: IDS.zoneA,
  p_customer_name: "HTTP Customer",
  p_customer_phone: "0500000000",
  p_delivery_address: "HTTP Test Address",
  p_customer_note: "Local HTTP integration",
  p_items: [{ menu_item_id: IDS.itemA, quantity: 2, selected_option_ids: [IDS.optionA] }],
  p_request_key: "a8000000-0000-4000-8000-000000000001",
  ...overrides,
});

const payloadB = {
  p_restaurant_id: IDS.restaurantB,
  p_branch_id: IDS.branchB,
  p_delivery_zone_id: IDS.zoneB,
  p_customer_name: "HTTP Customer B",
  p_customer_phone: "0500000001",
  p_delivery_address: "HTTP Tenant B Address",
  p_customer_note: "",
  p_items: [{ menu_item_id: IDS.itemB, quantity: 1 }],
  p_request_key: "b8000000-0000-4000-8000-000000000001",
};

const users = {};
for (const label of ["customer", "customer2", "ownerA", "managerA", "editorA", "ownerB", "admin"]) {
  users[label] = await signupAndLogin(label);
}
pass("7 synthetic users signed up through real GoTrue and received real JWTs");

// --- Customer profile and private address ownership ------------------------------
{
  const addressPath =
    "/rest/v1/customer_addresses?select=id,user_id,label,recipient_name,phone,city,address_line,details,is_default";
  const addressInput = {
    label: "home",
    recipient_name: "HTTP Customer",
    phone: "0599000000",
    city: "Gaza",
    address_line: "Nuseirat - Main Street",
    details: "Near the market",
  };
  const createA = await http(addressPath, {
    method: "POST",
    token: users.customer.token,
    body: { ...addressInput, user_id: users.customer.userId, is_default: false },
    headers: { Prefer: "return=representation" },
  });
  assert(
    createA.status === 201 && Array.isArray(createA.json) && createA.json.length === 1,
    "customer A can create a private delivery address",
    `HTTP ${createA.status}`,
  );
  const addressA = createA.json[0];
  assert(
    addressA.user_id === users.customer.userId && addressA.is_default === false,
    "new customer address is owned by the authenticated identity and is not default",
  );

  const createB = await http(addressPath, {
    method: "POST",
    token: users.customer2.token,
    body: {
      ...addressInput,
      recipient_name: "HTTP Customer B",
      address_line: "Deir al-Balah - Central Street",
      user_id: users.customer2.userId,
      is_default: false,
    },
    headers: { Prefer: "return=representation" },
  });
  assert(
    createB.status === 201 && Array.isArray(createB.json) && createB.json.length === 1,
    "customer B can create their own private delivery address",
    `HTTP ${createB.status}`,
  );
  const addressB = createB.json[0];

  const anonymousAddresses = await http("/rest/v1/customer_addresses?select=id");
  assert(
    anonymousAddresses.status >= 400,
    "anonymous users cannot query private customer addresses",
    `HTTP ${anonymousAddresses.status}`,
  );

  const customerBReadsA = await http(`/rest/v1/customer_addresses?select=id&id=eq.${addressA.id}`, {
    token: users.customer2.token,
  });
  assert(
    customerBReadsA.status === 200 &&
      Array.isArray(customerBReadsA.json) &&
      customerBReadsA.json.length === 0,
    "customer B cannot read customer A address",
  );

  const spoofedInsert = await http(addressPath, {
    method: "POST",
    token: users.customer2.token,
    body: { ...addressInput, user_id: users.customer.userId, is_default: false },
    headers: { Prefer: "return=representation" },
  });
  assert(
    spoofedInsert.status >= 400,
    "customer B cannot create an address under customer A identity",
    `HTTP ${spoofedInsert.status}`,
  );

  const setDefaultA = await rpc("set_default_customer_address", users.customer.token, {
    p_address_id: addressA.id,
  });
  assert(
    setDefaultA.status === 200 && setDefaultA.json === addressA.id,
    "customer A can set their own default address atomically",
    `HTTP ${setDefaultA.status}`,
  );

  const secondAddress = await http(addressPath, {
    method: "POST",
    token: users.customer.token,
    body: {
      ...addressInput,
      label: "work",
      recipient_name: "HTTP Customer",
      address_line: "Gaza - Work Office",
      user_id: users.customer.userId,
      is_default: false,
    },
    headers: { Prefer: "return=representation" },
  });
  assert(
    secondAddress.status === 201 &&
      Array.isArray(secondAddress.json) &&
      secondAddress.json.length === 1,
    "customer A can add a second address",
    `HTTP ${secondAddress.status}`,
  );
  const addressA2 = secondAddress.json[0];

  const setDefaultA2 = await rpc("set_default_customer_address", users.customer.token, {
    p_address_id: addressA2.id,
  });
  assert(
    setDefaultA2.status === 200 && setDefaultA2.json === addressA2.id,
    "switching the default address clears the previous default",
    `HTTP ${setDefaultA2.status}`,
  );

  const addressesA = await http(
    `/rest/v1/customer_addresses?select=id,is_default&user_id=eq.${users.customer.userId}&order=is_default.desc`,
    { token: users.customer.token },
  );
  assert(
    addressesA.status === 200 &&
      Array.isArray(addressesA.json) &&
      addressesA.json.filter((address) => address.is_default).length === 1 &&
      addressesA.json.find((address) => address.is_default)?.id === addressA2.id,
    "exactly one customer A address is default after a switch",
  );

  const crossDefault = await rpc("set_default_customer_address", users.customer2.token, {
    p_address_id: addressA.id,
  });
  assert(
    crossDefault.status >= 400,
    "customer B cannot make customer A address their default",
    `HTTP ${crossDefault.status}`,
  );

  const crossUpdate = await http(
    `/rest/v1/customer_addresses?id=eq.${addressA.id}&user_id=eq.${users.customer2.userId}`,
    {
      method: "PATCH",
      token: users.customer2.token,
      body: { address_line: "Unauthorized edit" },
      headers: { Prefer: "return=representation" },
    },
  );
  assert(
    crossUpdate.status === 200 && Array.isArray(crossUpdate.json) && crossUpdate.json.length === 0,
    "customer B cannot update customer A address",
  );

  const clearDefault = await rpc("set_default_customer_address", users.customer.token, {
    p_address_id: null,
  });
  assert(
    clearDefault.status === 200 && clearDefault.json === null,
    "customer A can clear their default address",
  );

  const ownUpdate = await http(
    `/rest/v1/customer_addresses?id=eq.${addressA.id}&user_id=eq.${users.customer.userId}`,
    {
      method: "PATCH",
      token: users.customer.token,
      body: { address_line: "Nuseirat - Updated Street" },
      headers: { Prefer: "return=representation" },
    },
  );
  assert(
    ownUpdate.status === 200 &&
      Array.isArray(ownUpdate.json) &&
      ownUpdate.json.length === 1 &&
      ownUpdate.json[0].address_line === "Nuseirat - Updated Street",
    "customer A can update their own address",
  );

  const crossDelete = await http(
    `/rest/v1/customer_addresses?id=eq.${addressA2.id}&user_id=eq.${users.customer2.userId}`,
    {
      method: "DELETE",
      token: users.customer2.token,
      headers: { Prefer: "return=representation" },
    },
  );
  assert(
    crossDelete.status === 200 && Array.isArray(crossDelete.json) && crossDelete.json.length === 0,
    "customer B cannot delete customer A address",
  );

  const ownDelete = await http(
    `/rest/v1/customer_addresses?id=eq.${addressA2.id}&user_id=eq.${users.customer.userId}`,
    {
      method: "DELETE",
      token: users.customer.token,
      headers: { Prefer: "return=representation" },
    },
  );
  assert(
    ownDelete.status === 200 && Array.isArray(ownDelete.json) && ownDelete.json.length === 1,
    "customer A can delete their own address",
  );

  const verifyB = await http(
    `/rest/v1/customer_addresses?select=id&user_id=eq.${users.customer2.userId}`,
    { token: users.customer2.token },
  );
  assert(
    verifyB.status === 200 &&
      Array.isArray(verifyB.json) &&
      verifyB.json.length === 1 &&
      verifyB.json[0].id === addressB.id,
    "customer B retains only their own address after cross-tenant attempts",
  );
}

seed({
  customer_id: users.customer.userId,
  customer2_id: users.customer2.userId,
  owner_a_id: users.ownerA.userId,
  manager_a_id: users.managerA.userId,
  editor_a_id: users.editorA.userId,
  owner_b_id: users.ownerB.userId,
  admin_id: users.admin.userId,
});

// --- Platform administrator moderation through real Auth + PostgREST -------------
{
  const adminRolePath = `/rest/v1/user_roles?select=user_id,role&user_id=eq.${users.admin.userId}&role=eq.admin&limit=1`;
  const adminRole = await http(adminRolePath, { token: users.admin.token });
  assert(
    adminRole.status === 200 &&
      Array.isArray(adminRole.json) &&
      adminRole.json.length === 1 &&
      adminRole.json[0]?.user_id === users.admin.userId &&
      adminRole.json[0]?.role === "admin",
    "the trusted platform admin can read only their own admin role",
    `HTTP ${adminRole.status}`,
  );

  const ordinaryRole = await http(
    `/rest/v1/user_roles?select=user_id,role&user_id=eq.${users.ownerA.userId}`,
    { token: users.ownerA.token },
  );
  assert(
    ordinaryRole.status === 200 &&
      Array.isArray(ordinaryRole.json) &&
      ordinaryRole.json.length === 0,
    "ordinary authenticated users cannot enumerate or read another user's platform role",
  );

  const list = await rpc("admin_list_restaurants", users.admin.token, {
    p_status: "all",
    p_search: "http-tenant",
    p_limit: 20,
    p_offset: 0,
  });
  const listedSlugs = Array.isArray(list.json) ? list.json.map((row) => row.slug) : [];
  assert(
    list.status === 200 &&
      listedSlugs.includes("http-tenant-a") &&
      listedSlugs.includes("http-tenant-b") &&
      listedSlugs.includes("http-tenant-c-draft"),
    "platform admin lists published, draft and incomplete restaurants through the protected RPC",
    `HTTP ${list.status}`,
  );

  const normalList = await rpc("admin_list_restaurants", users.ownerA.token, {
    p_status: "all",
    p_search: null,
    p_limit: 20,
    p_offset: 0,
  });
  assert(
    normalList.status >= 400,
    "normal restaurant staff cannot invoke the platform-wide restaurant listing RPC",
    `HTTP ${normalList.status}`,
  );

  const anonymousList = await rpc("admin_list_restaurants", undefined, {
    p_status: "all",
    p_search: null,
    p_limit: 20,
    p_offset: 0,
  });
  assert(
    anonymousList.status >= 400,
    "anonymous users cannot invoke platform administration RPCs",
    `HTTP ${anonymousList.status}`,
  );

  const selfGrant = await http("/rest/v1/user_roles", {
    method: "POST",
    token: users.ownerA.token,
    body: { user_id: users.ownerA.userId, role: "admin" },
    headers: { Prefer: "return=representation" },
  });
  assert(
    selfGrant.status >= 400,
    "ordinary users cannot grant themselves the platform-admin role",
    `HTTP ${selfGrant.status}`,
  );

  const incompletePublish = await rpc("admin_set_restaurant_publication", users.admin.token, {
    p_restaurant_id: "c1000000-0000-4000-8000-000000000001",
    p_is_published: true,
  });
  assert(
    incompletePublish.status >= 400,
    "platform admin cannot publish an incomplete restaurant",
    `HTTP ${incompletePublish.status}`,
  );

  const unpublish = await rpc("admin_set_restaurant_publication", users.admin.token, {
    p_restaurant_id: IDS.restaurantA,
    p_is_published: false,
  });
  assert(
    unpublish.status === 200 && unpublish.json === true,
    "platform admin can unpublish a complete restaurant",
    `HTTP ${unpublish.status}`,
  );

  const republish = await rpc("admin_set_restaurant_publication", users.admin.token, {
    p_restaurant_id: IDS.restaurantA,
    p_is_published: true,
  });
  assert(
    republish.status === 200 && republish.json === true,
    "platform admin can republish a complete restaurant after review",
    `HTTP ${republish.status}`,
  );

  const publicationAudit = psql(
    `SELECT count(*) FROM public.audit_events
     WHERE restaurant_id = '${IDS.restaurantA}'
       AND actor_user_id = '${users.admin.userId}'
       AND entity_type = 'restaurants'
       AND entity_id = '${IDS.restaurantA}'
       AND action = 'UPDATE'`,
  );
  assert(
    Number(publicationAudit) >= 2,
    "platform publication changes are recorded with the authenticated administrator as actor",
    `audit updates=${publicationAudit}`,
  );
}

// --- Public catalog RLS -----------------------------------------------------------
{
  const r = await http("/rest/v1/restaurants?select=id,slug,is_published&order=slug.asc");
  const slugs = Array.isArray(r.json) ? r.json.map((x) => x.slug) : [];
  assert(
    r.status === 200 && slugs.includes("http-tenant-a") && slugs.includes("http-tenant-b"),
    "anonymous catalog returns published tenants",
  );
  assert(!slugs.includes("http-tenant-c-draft"), "anonymous catalog hides unpublished tenant");

  const gazaDirectory = await http(
    "/rest/v1/restaurants?select=id,slug,branches!inner(service_area)&is_published=eq.true&branches.is_published=eq.true&branches.service_area=eq.gaza&order=slug.asc",
  );
  assert(
    gazaDirectory.status === 200 &&
      Array.isArray(gazaDirectory.json) &&
      gazaDirectory.json.length === 1 &&
      gazaDirectory.json[0]?.slug === "http-tenant-a" &&
      gazaDirectory.json[0]?.branches?.[0]?.service_area === "gaza",
    "PostgREST filters published restaurant discovery to Gaza branches",
    `HTTP ${gazaDirectory.status}, slugs ${Array.isArray(gazaDirectory.json) ? gazaDirectory.json.map((row) => row.slug).join(",") : "invalid"}`,
  );

  const northGazaDirectory = await http(
    "/rest/v1/restaurants?select=id,slug,branches!inner(service_area)&is_published=eq.true&branches.is_published=eq.true&branches.service_area=eq.north-gaza&order=slug.asc",
  );
  assert(
    northGazaDirectory.status === 200 &&
      Array.isArray(northGazaDirectory.json) &&
      northGazaDirectory.json.length === 1 &&
      northGazaDirectory.json[0]?.slug === "http-tenant-b" &&
      northGazaDirectory.json[0]?.branches?.[0]?.service_area === "north-gaza",
    "PostgREST filters published restaurant discovery to North Gaza branches",
    `HTTP ${northGazaDirectory.status}, slugs ${Array.isArray(northGazaDirectory.json) ? northGazaDirectory.json.map((row) => row.slug).join(",") : "invalid"}`,
  );

  const khanYunisDirectory = await http(
    "/rest/v1/restaurants?select=id,slug,branches!inner(service_area)&is_published=eq.true&branches.is_published=eq.true&branches.service_area=eq.khan-yunis",
  );
  assert(
    khanYunisDirectory.status === 200 &&
      Array.isArray(khanYunisDirectory.json) &&
      khanYunisDirectory.json.length === 1 &&
      khanYunisDirectory.json[0]?.slug === "http-tenant-a" &&
      khanYunisDirectory.json[0]?.branches?.[0]?.service_area === "khan-yunis",
    "PostgREST filters published restaurant discovery to Khan Yunis branches",
    `HTTP ${khanYunisDirectory.status}, rows ${Array.isArray(khanYunisDirectory.json) ? khanYunisDirectory.json.length : "invalid"}`,
  );

  const rafahDirectory = await http(
    "/rest/v1/restaurants?select=id,slug,branches!inner(service_area)&is_published=eq.true&branches.is_published=eq.true&branches.service_area=eq.rafah",
  );
  assert(
    rafahDirectory.status === 200 &&
      Array.isArray(rafahDirectory.json) &&
      rafahDirectory.json.length === 1 &&
      rafahDirectory.json[0]?.slug === "http-tenant-a" &&
      rafahDirectory.json[0]?.branches?.[0]?.service_area === "rafah",
    "PostgREST filters published restaurant discovery to Rafah branches",
    `HTTP ${rafahDirectory.status}, rows ${Array.isArray(rafahDirectory.json) ? rafahDirectory.json.length : "invalid"}`,
  );

  const deirDirectory = await http(
    "/rest/v1/restaurants?select=id,slug,branches!inner(service_area)&is_published=eq.true&branches.is_published=eq.true&branches.service_area=eq.deir-al-balah",
  );
  assert(
    deirDirectory.status === 200 &&
      Array.isArray(deirDirectory.json) &&
      deirDirectory.json.length === 1 &&
      deirDirectory.json[0]?.slug === "http-tenant-b" &&
      deirDirectory.json[0]?.branches?.[0]?.service_area === "deir-al-balah",
    "PostgREST filters published restaurant discovery to Deir al-Balah branches",
    `HTTP ${deirDirectory.status}, rows ${Array.isArray(deirDirectory.json) ? deirDirectory.json.length : "invalid"}`,
  );

  const unknownAreaDirectory = await http(
    "/rest/v1/restaurants?select=id,slug,branches!inner(service_area)&is_published=eq.true&branches.is_published=eq.true&branches.service_area=eq.not-a-governorate",
  );
  assert(
    unknownAreaDirectory.status === 200 &&
      Array.isArray(unknownAreaDirectory.json) &&
      unknownAreaDirectory.json.length === 0,
    "PostgREST returns no restaurant for an unsupported service-area value",
    `HTTP ${unknownAreaDirectory.status}, rows ${Array.isArray(unknownAreaDirectory.json) ? unknownAreaDirectory.json.length : "invalid"}`,
  );

  const memberships = await http("/rest/v1/restaurant_memberships?select=user_id");
  assert(
    memberships.status >= 400 || (Array.isArray(memberships.json) && memberships.json.length === 0),
    "anonymous cannot read memberships",
    `HTTP ${memberships.status}`,
  );

  const publicCatalogTables = [
    { name: "branches", expectedCount: 5 },
    { name: "categories", expectedCount: 2 },
    { name: "menu_items", expectedCount: 2 },
    { name: "menu_item_modifier_groups", expectedCount: 1 },
    { name: "modifier_groups", expectedCount: 1 },
    { name: "modifier_options", expectedCount: 1 },
  ];
  const publicCatalogRows = new Map();
  for (const table of publicCatalogTables) {
    const response = await http(`/rest/v1/${table.name}?select=*&order=id.asc`);
    assert(
      response.status === 200 &&
        Array.isArray(response.json) &&
        response.json.length === table.expectedCount,
      `anonymous can read the published ${table.name} catalog`,
      `HTTP ${response.status}, rows ${Array.isArray(response.json) ? response.json.length : "invalid"}`,
    );
    publicCatalogRows.set(table.name, response.json);
  }
  const publicLinks = publicCatalogRows.get("menu_item_modifier_groups");
  assert(
    publicLinks[0]?.restaurant_id === IDS.restaurantA &&
      publicLinks[0]?.menu_item_id === IDS.itemA &&
      publicLinks[0]?.modifier_group_id === "a6000000-0000-4000-8000-000000000001",
    "anonymous modifier-group links remain scoped to the published item and restaurant",
  );
  const publicOptions = publicCatalogRows.get("modifier_options");
  assert(
    publicOptions[0]?.restaurant_id === IDS.restaurantA &&
      publicOptions[0]?.modifier_group_id === "a6000000-0000-4000-8000-000000000001",
    "anonymous modifier options remain scoped to their published group",
  );
}

// --- Restaurant self-service and membership management over real Auth/PostgREST ----
{
  const createSlug = `http-created-${RUN_ID.replace(/[^a-z0-9-]/gi, "-").toLowerCase()}`;
  const anonymousCreate = await rpc("create_restaurant", ANON_KEY, {
    p_slug: `${createSlug}-anon`,
    p_name_ar: "مطعم مجهول",
    p_name_en: "Anonymous Restaurant",
    p_currency_code: "ILS",
  });
  assert(
    anonymousCreate.status >= 400,
    "anonymous cannot execute create_restaurant",
    `HTTP ${anonymousCreate.status}`,
  );

  const created = await rpc("create_restaurant", users.customer.token, {
    p_slug: createSlug,
    p_name_ar: "مطعم جديد",
    p_name_en: "HTTP Created Restaurant",
    p_currency_code: "ILS",
  });
  assert(
    created.status === 200 &&
      typeof created.json === "string" &&
      /^[0-9a-f-]{36}$/i.test(created.json),
    "signed-in user creates an unpublished restaurant through the RPC",
    `HTTP ${created.status}`,
  );
  const createdId = created.json;

  // Account-level rolling 24-hour quota: at most three successful self-service creations.
  const secondCreate = await rpc("create_restaurant", users.customer.token, {
    p_slug: `${createSlug}-second`,
    p_name_ar: "مطعم ثاني",
    p_name_en: "Second Restaurant",
    p_currency_code: "ILS",
  });
  assert(
    secondCreate.status === 200,
    "account may create a second restaurant inside quota",
    `HTTP ${secondCreate.status}`,
  );
  const thirdCreate = await rpc("create_restaurant", users.customer.token, {
    p_slug: `${createSlug}-third`,
    p_name_ar: "مطعم ثالث",
    p_name_en: "Third Restaurant",
    p_currency_code: "ILS",
  });
  assert(
    thirdCreate.status === 200,
    "account may create a third restaurant inside quota",
    `HTTP ${thirdCreate.status}`,
  );
  const fourthCreate = await rpc("create_restaurant", users.customer.token, {
    p_slug: `${createSlug}-fourth`,
    p_name_ar: "مطعم رابع",
    p_name_en: "Fourth Restaurant",
    p_currency_code: "ILS",
  });
  assert(
    fourthCreate.status >= 400 && /Restaurant creation limit reached/i.test(fourthCreate.text),
    "fourth self-service restaurant creation is rejected by the 24-hour quota",
    `HTTP ${fourthCreate.status}`,
  );
  assert(
    psql(
      `SELECT count(*) FROM public.restaurant_memberships rm JOIN public.restaurants r ON r.id=rm.restaurant_id WHERE rm.user_id='${users.customer.userId}' AND rm.role='owner' AND r.created_at >= now() - interval '24 hours'`,
    ) === "3",
    "rate limit rejects without creating a fourth restaurant",
  );

  // Parallel requests at the quota boundary must serialize: only one of two
  // simultaneous third-restaurant attempts for a fresh account may commit.
  for (const suffix of ["first", "second"]) {
    const preCreate = await rpc("create_restaurant", users.customer2.token, {
      p_slug: `${createSlug}-parallel-${suffix}`,
      p_name_ar: "مطعم متزامن",
      p_name_en: `Parallel ${suffix}`,
      p_currency_code: "ILS",
    });
    assert(
      preCreate.status === 200,
      `parallel-quota account creates its ${suffix} restaurant`,
      `HTTP ${preCreate.status}`,
    );
  }
  const parallelCreates = await Promise.all(
    ["third", "fourth"].map((suffix) =>
      rpc("create_restaurant", users.customer2.token, {
        p_slug: `${createSlug}-parallel-${suffix}`,
        p_name_ar: "مطعم متزامن",
        p_name_en: `Parallel ${suffix}`,
        p_currency_code: "ILS",
      }),
    ),
  );
  const parallelSuccesses = parallelCreates.filter((result) => result.status === 200);
  const parallelRateLimited = parallelCreates.filter(
    (result) => result.status >= 400 && /Restaurant creation limit reached/i.test(result.text),
  );
  assert(
    parallelSuccesses.length === 1 && parallelRateLimited.length === 1,
    "parallel requests at restaurant quota boundary yield exactly one success and one rate-limit rejection",
    `statuses ${parallelCreates.map((result) => result.status).join(",")}`,
  );
  assert(
    psql(
      `SELECT count(*) FROM public.restaurant_memberships rm JOIN public.restaurants r ON r.id=rm.restaurant_id WHERE rm.user_id='${users.customer2.userId}' AND rm.role='owner' AND r.created_at >= now() - interval '24 hours'`,
    ) === "3",
    "concurrent quota requests cannot create a fourth restaurant",
  );

  const ownRestaurant = await http(
    `/rest/v1/restaurants?select=id,slug,is_published&id=eq.${createdId}`,
    { token: users.customer.token },
  );
  assert(
    ownRestaurant.status === 200 &&
      ownRestaurant.json.length === 1 &&
      ownRestaurant.json[0].slug === createSlug &&
      ownRestaurant.json[0].is_published === false,
    "new owner reads the unpublished restaurant created for their account",
  );

  const ownMembership = await http(
    `/rest/v1/restaurant_memberships?select=role,restaurant_id&restaurant_id=eq.${createdId}&user_id=eq.${users.customer.userId}`,
    { token: users.customer.token },
  );
  assert(
    ownMembership.status === 200 &&
      ownMembership.json.length === 1 &&
      ownMembership.json[0].role === "owner",
    "create_restaurant automatically assigns auth.uid() as the sole owner",
  );

  const anonymousDraft = await http(`/rest/v1/restaurants?select=id&id=eq.${createdId}`);
  assert(
    anonymousDraft.status === 200 && anonymousDraft.json.length === 0,
    "anonymous catalog cannot read the newly created unpublished restaurant",
  );

  const editorCreate = await rpc("set_restaurant_member", users.editorA.token, {
    p_restaurant_id: createdId,
    p_user_id: users.customer2.userId,
    p_role: "editor",
  });
  assert(
    editorCreate.status >= 400,
    "an editor cannot add members to a restaurant",
    `HTTP ${editorCreate.status}`,
  );

  const otherTenantCreate = await rpc("set_restaurant_member", users.ownerB.token, {
    p_restaurant_id: createdId,
    p_user_id: users.customer2.userId,
    p_role: "editor",
  });
  assert(
    otherTenantCreate.status >= 400,
    "another tenant owner cannot manage this restaurant's memberships",
    `HTTP ${otherTenantCreate.status}`,
  );

  const promoteToOwner = await rpc("set_restaurant_member", users.customer.token, {
    p_restaurant_id: createdId,
    p_user_id: users.customer2.userId,
    p_role: "owner",
  });
  assert(
    promoteToOwner.status >= 400,
    "restaurant owner RPC cannot assign another owner",
    `HTTP ${promoteToOwner.status}`,
  );

  const addEditor = await rpc("set_restaurant_member", users.customer.token, {
    p_restaurant_id: createdId,
    p_user_id: users.editorA.userId,
    p_role: "editor",
  });
  assert(
    addEditor.status === 204,
    "restaurant owner can add a non-owner editor",
    `HTTP ${addEditor.status}`,
  );

  const editorMembership = await http(
    `/rest/v1/restaurant_memberships?select=role&restaurant_id=eq.${createdId}&user_id=eq.${users.editorA.userId}`,
    { token: users.customer.token },
  );
  assert(
    editorMembership.status === 200 &&
      editorMembership.json.length === 1 &&
      editorMembership.json[0].role === "editor",
    "owner-added editor membership is stored with the requested role",
  );

  const editorManage = await rpc("set_restaurant_member", users.editorA.token, {
    p_restaurant_id: createdId,
    p_user_id: users.customer2.userId,
    p_role: "manager",
  });
  assert(
    editorManage.status >= 400,
    "editor cannot promote another member to manager",
    `HTTP ${editorManage.status}`,
  );

  const updateMember = await rpc("set_restaurant_member", users.customer.token, {
    p_restaurant_id: createdId,
    p_user_id: users.editorA.userId,
    p_role: "manager",
  });
  assert(
    updateMember.status === 204,
    "owner can update a non-owner member role",
    `HTTP ${updateMember.status}`,
  );

  const removeMember = await rpc("set_restaurant_member", users.customer.token, {
    p_restaurant_id: createdId,
    p_user_id: users.editorA.userId,
    p_role: null,
  });
  assert(
    removeMember.status === 204,
    "owner can remove a non-owner member",
    `HTTP ${removeMember.status}`,
  );

  const removedMembership = await http(
    `/rest/v1/restaurant_memberships?select=user_id&restaurant_id=eq.${createdId}&user_id=eq.${users.editorA.userId}`,
    { token: users.customer.token },
  );
  assert(
    removedMembership.status === 200 && removedMembership.json.length === 0,
    "removed membership is no longer visible to the owner",
  );

  const directInsert = await http("/rest/v1/restaurants", {
    method: "POST",
    token: users.customer.token,
    body: {
      slug: `${createSlug}-direct`,
      name_ar: "إدخال مباشر",
      name_en: "Direct Insert",
      currency_code: "ILS",
    },
  });
  assert(
    directInsert.status >= 400,
    "authenticated users cannot bypass create_restaurant with direct table inserts",
    `HTTP ${directInsert.status}`,
  );
}

// --- Unauthorized / anonymous roles -----------------------------------------------
{
  const anonOrder = await rpc(
    "submit_order",
    ANON_KEY,
    payloadA({ p_request_key: "a8000000-0000-4000-8000-000000000099" }),
  );
  assert(anonOrder.status >= 400, "anonymous submit_order is rejected", `HTTP ${anonOrder.status}`);
  const anonTransition = await rpc("transition_order_status", ANON_KEY, {
    p_order_id: IDS.restaurantA,
    p_next_status: "accepted",
  });
  assert(
    anonTransition.status >= 400,
    "anonymous transition_order_status is rejected",
    `HTTP ${anonTransition.status}`,
  );
  const anonOrders = await http("/rest/v1/orders?select=id");
  assert(
    anonOrders.status >= 400 || (Array.isArray(anonOrders.json) && anonOrders.json.length === 0),
    "anonymous cannot read orders",
    `HTTP ${anonOrders.status}`,
  );
  assert(
    psql("SELECT count(*) FROM public.orders") === "0",
    "no order rows exist after anonymous attempts",
  );
}

// --- Happy path with modifier and server-side totals ------------------------------
let orderA1;
{
  const r = await rpc("submit_order", users.customer.token, payloadA());
  assert(
    r.status === 200 && typeof r.json === "string" && /^[0-9a-f-]{36}$/i.test(r.json),
    "customer submit_order happy path returns real order UUID",
    `HTTP ${r.status}`,
  );
  orderA1 = r.json;
  const row = psql(
    `SELECT subtotal::text || '|' || delivery_fee::text || '|' || total::text || '|' || status FROM public.orders WHERE id='${orderA1}'`,
  );
  assert(
    row === "55.0000|5.0000|60.0000|pending",
    "database stored server-calculated subtotal, delivery fee and total",
    row,
  );
  const item = psql(
    `SELECT unit_price::text || '|' || quantity || '|' || line_total::text || '|' || (selected_options->0->>'name_en') || '|' || item_name_en FROM public.order_items WHERE order_id='${orderA1}'`,
  );
  assert(
    item === "27.5000|2|55.0000|Option A1|Meal A",
    "order item snapshot stores price, option label and line total",
    item,
  );
  const own = await http(`/rest/v1/orders?select=id,total,status&id=eq.${orderA1}`, {
    token: users.customer.token,
  });
  assert(
    own.status === 200 && own.json.length === 1 && own.json[0].status === "pending",
    "customer reads own order through PostgREST RLS",
    `HTTP ${own.status}`,
  );
  const ownItems = await http(
    `/rest/v1/order_items?select=id,quantity,line_total&order_id=eq.${orderA1}`,
    { token: users.customer.token },
  );
  assert(
    ownItems.status === 200 && ownItems.json.length === 1,
    "customer reads own order items through PostgREST RLS",
    `HTTP ${ownItems.status}`,
  );
}

// --- Price tampering --------------------------------------------------------------
{
  const unknownArg = await rpc("submit_order", users.customer.token, {
    ...payloadA({ p_request_key: "a8000000-0000-4000-8000-000000000002" }),
    p_total: "0.01",
  });
  assert(
    unknownArg.status >= 400 && unknownArg.status < 500,
    "client-supplied total argument is rejected by PostgREST RPC signature",
    `HTTP ${unknownArg.status}`,
  );
  const tampered = await rpc(
    "submit_order",
    users.customer.token,
    payloadA({
      p_request_key: "a8000000-0000-4000-8000-000000000003",
      p_items: [
        {
          menu_item_id: IDS.itemA,
          quantity: 2,
          selected_option_ids: [IDS.optionA],
          price: "0.01",
          unit_price: "0.01",
          line_total: "0.01",
        },
      ],
    }),
  );
  assert(
    tampered.status === 200 && typeof tampered.json === "string",
    "tampered item price fields are ignored and RPC still returns server order UUID",
    `HTTP ${tampered.status}`,
  );
  const total = psql(`SELECT total::text FROM public.orders WHERE id='${tampered.json}'`);
  assert(total === "60.0000", "tampered client prices do not change stored server total", total);
  const count = psql(
    "SELECT count(*) FROM public.orders WHERE request_key IN ('a8000000-0000-4000-8000-000000000002','a8000000-0000-4000-8000-000000000003')",
  );
  assert(count === "1", "rejected total-parameter request wrote no order row", `rows=${count}`);
}

// --- Cross-restaurant item, branch and zone rejection ------------------------------
{
  const crossItem = await rpc(
    "submit_order",
    users.customer.token,
    payloadA({
      p_request_key: "a8000000-0000-4000-8000-000000000004",
      p_items: [{ menu_item_id: IDS.itemB, quantity: 1 }],
    }),
  );
  assert(
    crossItem.status >= 400 &&
      crossItem.status < 500 &&
      /Menu item unavailable/i.test(crossItem.text),
    "cross-restaurant menu item is rejected",
    `HTTP ${crossItem.status}`,
  );
  const crossBranch = await rpc(
    "submit_order",
    users.customer.token,
    payloadA({ p_request_key: "a8000000-0000-4000-8000-000000000005", p_branch_id: IDS.branchB }),
  );
  assert(
    crossBranch.status >= 400 && /Branch unavailable/i.test(crossBranch.text),
    "cross-restaurant branch is rejected",
    `HTTP ${crossBranch.status}`,
  );
  const crossZone = await rpc(
    "submit_order",
    users.customer.token,
    payloadA({
      p_request_key: "a8000000-0000-4000-8000-000000000006",
      p_delivery_zone_id: IDS.zoneB,
    }),
  );
  assert(
    crossZone.status >= 400 && /Delivery zone unavailable/i.test(crossZone.text),
    "cross-restaurant delivery zone is rejected",
    `HTTP ${crossZone.status}`,
  );
  const count = psql(
    "SELECT count(*) FROM public.orders WHERE request_key IN ('a8000000-0000-4000-8000-000000000004','a8000000-0000-4000-8000-000000000005','a8000000-0000-4000-8000-000000000006')",
  );
  assert(count === "0", "failed cross-tenant RPC calls wrote no orders", `rows=${count}`);
}

// --- Second tenant order for isolation checks --------------------------------------
let orderB1;
{
  const r = await rpc("submit_order", users.customer2.token, payloadB);
  assert(
    r.status === 200 && typeof r.json === "string",
    "second tenant customer creates own order",
    `HTTP ${r.status}`,
  );
  orderB1 = r.json;
  const total = psql(`SELECT total::text FROM public.orders WHERE id='${orderB1}'`);
  assert(total === "36.0000", "second tenant order total is server-calculated", total);
}

// --- Idempotency (same key) --------------------------------------------------------
{
  const again = await rpc("submit_order", users.customer.token, payloadA());
  assert(
    again.status === 200 && again.json === orderA1,
    "same key and payload returns the same order UUID",
    `HTTP ${again.status}`,
  );
  const conflict = await rpc(
    "submit_order",
    users.customer.token,
    payloadA({
      p_customer_name: "Different Payload",
      p_request_key: "a8000000-0000-4000-8000-000000000001",
    }),
  );
  assert(
    conflict.status >= 400 && /different payload/i.test(conflict.text),
    "same key with different payload is rejected",
    `HTTP ${conflict.status}`,
  );
  const count = psql(
    "SELECT count(*) FROM public.orders WHERE request_key='a8000000-0000-4000-8000-000000000001'",
  );
  assert(count === "1", "idempotent retries stored exactly one order", `rows=${count}`);
}

// --- Concurrent retry through PostgREST --------------------------------------------
{
  const payload = payloadA({
    p_request_key: "a8000000-0000-4000-8000-000000000007",
    p_customer_note: "Concurrent HTTP retry",
  });
  const results = await Promise.all(
    [0, 1, 2, 3].map(() => rpc("submit_order", users.customer.token, payload)),
  );
  const ids = new Set(results.map((r) => r.json));
  assert(
    results.every((r) => r.status === 200) &&
      ids.size === 1 &&
      /^[0-9a-f-]{36}$/i.test([...ids][0]),
    "4 concurrent HTTP retries all return one order UUID",
    `HTTP ${results.map((r) => r.status).join(",")}`,
  );
  const count = psql(
    "SELECT count(*) FROM public.orders WHERE request_key='a8000000-0000-4000-8000-000000000007'",
  );
  const items = psql(`SELECT count(*) FROM public.order_items WHERE order_id='${[...ids][0]}'`);
  assert(
    count === "1" && items === "1",
    "concurrent retries created exactly one order and one item line",
    `orders=${count} items=${items}`,
  );
}

// --- RLS tenant isolation ----------------------------------------------------------
{
  const idsOf = (r) => (Array.isArray(r.json) ? r.json.map((x) => x.id) : []);
  const cust1 = await http("/rest/v1/orders?select=id", { token: users.customer.token });
  const cust1Ids = idsOf(cust1);
  assert(
    cust1.status === 200 && cust1Ids.includes(orderA1) && !cust1Ids.includes(orderB1),
    "customer sees only own orders, not other customer orders",
  );
  const cust2 = await http("/rest/v1/orders?select=id", { token: users.customer2.token });
  const cust2Ids = idsOf(cust2);
  assert(
    cust2.status === 200 && cust2Ids.length === 1 && cust2Ids[0] === orderB1,
    "second customer sees only own tenant B order",
  );

  const history = await http(
    `/rest/v1/orders?select=id,customer_id,status,currency_code,subtotal::text,delivery_fee::text,total::text,created_at,updated_at&customer_id=eq.${users.customer.userId}&order=created_at.desc,id.desc&limit=30`,
    { token: users.customer.token },
  );
  assert(
    history.status === 200 &&
      Array.isArray(history.json) &&
      history.json.some((order) => order.id === orderA1) &&
      history.json.every((order) => order.customer_id === users.customer.userId) &&
      history.json.every((order) => typeof order.total === "string"),
    "customer order-history query returns only owned orders and exact decimal strings",
  );

  const historyOrderIds = history.json.map((order) => order.id);
  const historyItems = await http(
    `/rest/v1/order_items?select=id,order_id,item_name_ar,item_name_en,unit_price::text,quantity,selected_options,line_total::text&order_id=in.(${historyOrderIds.join(",")})`,
    { token: users.customer.token },
  );
  assert(
    historyItems.status === 200 &&
      Array.isArray(historyItems.json) &&
      historyItems.json.length >= 1 &&
      historyItems.json.every((item) => historyOrderIds.includes(item.order_id)) &&
      historyItems.json.every((item) => typeof item.line_total === "string"),
    "customer order-history item query is limited to owned orders and exact prices",
  );
  const ownerA = await http("/rest/v1/orders?select=id", { token: users.ownerA.token });
  const ownerAIds = idsOf(ownerA);
  assert(
    ownerA.status === 200 && ownerAIds.includes(orderA1) && !ownerAIds.includes(orderB1),
    "tenant A owner reads tenant A orders only",
  );
  const ownerB = await http("/rest/v1/orders?select=id", { token: users.ownerB.token });
  const ownerBIds = idsOf(ownerB);
  assert(
    ownerB.status === 200 && ownerBIds.length === 1 && ownerBIds[0] === orderB1,
    "tenant B owner reads tenant B orders only",
  );
  const editorA = await http("/rest/v1/orders?select=id", { token: users.editorA.token });
  assert(
    editorA.status === 200 && idsOf(editorA).includes(orderA1) && !idsOf(editorA).includes(orderB1),
    "tenant A editor reads tenant A orders only",
  );
  const admin = await http("/rest/v1/orders?select=id", { token: users.admin.token });
  assert(
    admin.status === 200 && idsOf(admin).length === 0,
    "platform admin without membership reads no order rows through RLS",
    `rows=${idsOf(admin).length}`,
  );

  const itemsB = await http("/rest/v1/order_items?select=order_id", { token: users.ownerB.token });
  const itemsBIds = (itemsB.json || []).map((x) => x.order_id);
  assert(
    itemsB.status === 200 && itemsBIds.includes(orderB1) && !itemsBIds.includes(orderA1),
    "tenant B staff cannot read tenant A order items",
  );
  const itemsA = await http("/rest/v1/order_items?select=order_id", {
    token: users.customer.token,
  });
  const itemsAIds = (itemsA.json || []).map((x) => x.order_id);
  assert(
    itemsA.status === 200 && itemsAIds.includes(orderA1) && !itemsAIds.includes(orderB1),
    "customer sees own order items only",
  );
}

// --- Direct table writes blocked ---------------------------------------------------
{
  const forbiddenCodes = new Set([401, 403]);
  const attempts = [
    [
      "customer insert orders",
      await http("/rest/v1/orders", {
        method: "POST",
        token: users.customer.token,
        body: {
          customer_id: users.customer.userId,
          restaurant_id: IDS.restaurantA,
          branch_id: IDS.branchA,
          request_key: "a8000000-0000-4000-8000-000000000008",
          request_fingerprint: "0".repeat(32),
          currency_code: "ILS",
          customer_name: "X",
          customer_phone: "12345",
          delivery_address: "Addr",
          subtotal: 0,
          delivery_fee: 0,
          total: 0,
        },
      }),
    ],
    [
      "owner update orders status",
      await http(`/rest/v1/orders?id=eq.${orderA1}`, {
        method: "PATCH",
        token: users.ownerA.token,
        body: { status: "completed" },
      }),
    ],
    [
      "customer delete orders",
      await http(`/rest/v1/orders?id=eq.${orderA1}`, {
        method: "DELETE",
        token: users.customer.token,
      }),
    ],
    [
      "customer insert order_items",
      await http("/rest/v1/order_items", {
        method: "POST",
        token: users.customer.token,
        body: {
          order_id: orderA1,
          restaurant_id: IDS.restaurantA,
          item_name_ar: "x",
          item_name_en: "x",
          unit_price: 0,
          quantity: 1,
          line_total: 0,
        },
      }),
    ],
    [
      "owner update order_items",
      await http(`/rest/v1/order_items?order_id=eq.${orderA1}`, {
        method: "PATCH",
        token: users.ownerA.token,
        body: { quantity: 9 },
      }),
    ],
    [
      "customer delete order_items",
      await http(`/rest/v1/order_items?order_id=eq.${orderA1}`, {
        method: "DELETE",
        token: users.customer.token,
      }),
    ],
  ];
  for (const [name, r] of attempts) {
    assert(forbiddenCodes.has(r.status), `direct table write blocked: ${name}`, `HTTP ${r.status}`);
  }
  const status = psql(
    `SELECT status || '|' || (SELECT count(*) FROM public.order_items WHERE order_id='${orderA1}' AND quantity=2) FROM public.orders WHERE id='${orderA1}'`,
  );
  assert(status === "pending|1", "order and items unchanged after blocked direct writes", status);
}

// --- Status transition rules and role checks --------------------------------------
{
  const moved = await rpc("transition_order_status", users.customer.token, {
    p_order_id: orderA1,
    p_next_status: "accepted",
  });
  assert(moved.status >= 400, "customer cannot transition order status", `HTTP ${moved.status}`);
  const editor = await rpc("transition_order_status", users.editorA.token, {
    p_order_id: orderA1,
    p_next_status: "accepted",
  });
  assert(
    editor.status >= 400,
    "restaurant editor cannot transition order status",
    `HTTP ${editor.status}`,
  );
  const admin = await rpc("transition_order_status", users.admin.token, {
    p_order_id: orderA1,
    p_next_status: "accepted",
  });
  assert(
    admin.status >= 400,
    "platform admin is not tenant staff and cannot transition order status",
    `HTTP ${admin.status}`,
  );
  const otherTenant = await rpc("transition_order_status", users.ownerB.token, {
    p_order_id: orderA1,
    p_next_status: "accepted",
  });
  assert(
    otherTenant.status >= 400,
    "second tenant owner cannot transition tenant A order",
    `HTTP ${otherTenant.status}`,
  );

  const skip = await rpc("transition_order_status", users.ownerA.token, {
    p_order_id: orderA1,
    p_next_status: "ready",
  });
  assert(
    skip.status >= 400 && /Invalid order status transition/i.test(skip.text),
    "pending -> ready transition is rejected",
    `HTTP ${skip.status}`,
  );
  assert(
    psql(`SELECT status FROM public.orders WHERE id='${orderA1}'`) === "pending",
    "status stays pending after rejected skip",
  );

  const accepted = await rpc("transition_order_status", users.ownerA.token, {
    p_order_id: orderA1,
    p_next_status: "accepted",
  });
  assert(
    accepted.status === 204,
    "owner pending -> accepted is allowed",
    `HTTP ${accepted.status}`,
  );
  const preparing = await rpc("transition_order_status", users.managerA.token, {
    p_order_id: orderA1,
    p_next_status: "preparing",
  });
  assert(
    preparing.status === 204,
    "manager accepted -> preparing is allowed",
    `HTTP ${preparing.status}`,
  );
  const ready = await rpc("transition_order_status", users.ownerA.token, {
    p_order_id: orderA1,
    p_next_status: "ready",
  });
  assert(ready.status === 204, "owner preparing -> ready is allowed", `HTTP ${ready.status}`);
  const cancelReady = await rpc("transition_order_status", users.ownerA.token, {
    p_order_id: orderA1,
    p_next_status: "cancelled",
  });
  assert(
    cancelReady.status >= 400,
    "ready -> cancelled transition is rejected",
    `HTTP ${cancelReady.status}`,
  );
  const skipDelivery = await rpc("transition_order_status", users.ownerA.token, {
    p_order_id: orderA1,
    p_next_status: "completed",
  });
  assert(
    skipDelivery.status >= 400,
    "ready -> completed cannot skip the restaurant delivery handoff",
    `HTTP ${skipDelivery.status}`,
  );
  const outForDelivery = await rpc("transition_order_status", users.ownerA.token, {
    p_order_id: orderA1,
    p_next_status: "out_for_delivery",
  });
  assert(
    outForDelivery.status === 204,
    "owner can mark the order out for delivery",
    `HTTP ${outForDelivery.status}`,
  );
  const cancelOutForDelivery = await rpc("transition_order_status", users.ownerA.token, {
    p_order_id: orderA1,
    p_next_status: "cancelled",
  });
  assert(
    cancelOutForDelivery.status >= 400,
    "out_for_delivery -> cancelled transition is rejected",
    `HTTP ${cancelOutForDelivery.status}`,
  );
  const completed = await rpc("transition_order_status", users.ownerA.token, {
    p_order_id: orderA1,
    p_next_status: "completed",
  });
  assert(
    completed.status === 204,
    "owner can confirm delivery completion after dispatch",
    `HTTP ${completed.status}`,
  );
  const auditResponse = await http(
    `/rest/v1/audit_events?select=actor_user_id,entity_type,entity_id,action,details&entity_type=eq.order_status&entity_id=eq.${orderA1}&order=id.asc`,
    { token: users.ownerA.token },
  );
  const auditHistory = Array.isArray(auditResponse.json) ? auditResponse.json : [];
  assert(
    auditResponse.status === 200 &&
      auditHistory.length === 5 &&
      auditHistory.every(
        (event) =>
          event.entity_type === "order_status" &&
          event.entity_id === orderA1 &&
          event.action === "UPDATE",
      ),
    "restaurant owner can read exactly five order status audit events",
    `HTTP ${auditResponse.status}, events ${auditHistory.length}`,
  );
  assert(
    auditHistory
      .map((event) => `${event.details?.previous_status}->${event.details?.new_status}`)
      .join("|") ===
      "pending->accepted|accepted->preparing|preparing->ready|ready->out_for_delivery|out_for_delivery->completed",
    "HTTP order audit records the full ordered delivery lifecycle",
  );
  assert(
    auditHistory[0]?.actor_user_id === users.ownerA.userId &&
      auditHistory[1]?.actor_user_id === users.managerA.userId,
    "HTTP order audit identifies the owner and manager who performed transitions",
  );

  const editorAudit = await http(
    `/rest/v1/audit_events?select=id&entity_type=eq.order_status&entity_id=eq.${orderA1}`,
    { token: users.editorA.token },
  );
  assert(
    editorAudit.status === 200 && Array.isArray(editorAudit.json) && editorAudit.json.length === 0,
    "restaurant editor cannot read owner/manager-only audit events",
    `HTTP ${editorAudit.status}`,
  );

  const afterDone = await rpc("transition_order_status", users.ownerA.token, {
    p_order_id: orderA1,
    p_next_status: "accepted",
  });
  assert(
    afterDone.status >= 400,
    "completed -> accepted transition is rejected",
    `HTTP ${afterDone.status}`,
  );

  const cancel = await rpc("transition_order_status", users.managerA.token, {
    p_order_id: orderB1,
    p_next_status: "accepted",
  });
  assert(
    cancel.status >= 400,
    "tenant A manager cannot transition tenant B order",
    `HTTP ${cancel.status}`,
  );
  const cancelOwn = await rpc("transition_order_status", users.ownerB.token, {
    p_order_id: orderB1,
    p_next_status: "cancelled",
  });
  assert(
    cancelOwn.status === 204,
    "tenant B owner pending -> cancelled is allowed",
    `HTTP ${cancelOwn.status}`,
  );
  const reopen = await rpc("transition_order_status", users.ownerB.token, {
    p_order_id: orderB1,
    p_next_status: "accepted",
  });
  assert(
    reopen.status >= 400,
    "cancelled -> accepted transition is rejected",
    `HTTP ${reopen.status}`,
  );
  assert(
    psql(`SELECT status FROM public.orders WHERE id='${orderA1}'`) === "completed" &&
      psql(`SELECT status FROM public.orders WHERE id='${orderB1}'`) === "cancelled",
    "final stored statuses match transition history",
  );
}

// --- Currency lock through real PostgREST restaurant update -----------------------
{
  const patch = await http(`/rest/v1/restaurants?id=eq.${IDS.restaurantA}`, {
    method: "PATCH",
    token: users.ownerA.token,
    body: { currency_code: "USD" },
  });
  assert(
    patch.status >= 400,
    "restaurant owner cannot change currency while priced catalog and orders exist",
    `HTTP ${patch.status}`,
  );
  const currency = psql(
    `SELECT currency_code FROM public.restaurants WHERE id='${IDS.restaurantA}'`,
  );
  assert(currency === "ILS", "restaurant currency remains unchanged", currency);
  const ownerB = await http(`/rest/v1/restaurants?id=eq.${IDS.restaurantA}`, {
    method: "PATCH",
    token: users.ownerB.token,
    body: { name_en: "Hijacked" },
  });
  assert(
    ownerB.status === 204 || ownerB.status === 200 || ownerB.status >= 400,
    "cross-tenant owner update returns without changing tenant A",
    `HTTP ${ownerB.status}`,
  );
  assert(
    psql(`SELECT name_en FROM public.restaurants WHERE id='${IDS.restaurantA}'`) === "Tenant A",
    "tenant B owner cannot change tenant A restaurant",
  );
}

// --- Checkout consistency while a catalog price is edited concurrently ------------
{
  const requestKey = "b8000000-0000-4000-8000-000000000002";
  const lockAppName = `dawqly_price_lock_${RUN_ID.replace(/[^a-z0-9_]/gi, "_")}`;
  let updaterError = "";
  let updaterClosed = false;

  const updater = spawn(PSQL, [DB_URL, "-X", "-qAt", "-v", "ON_ERROR_STOP=1"], {
    env: { ...process.env, PGAPPNAME: lockAppName },
    stdio: ["pipe", "ignore", "pipe"],
  });
  updater.stderr.setEncoding("utf8");
  updater.stderr.on("data", (chunk) => {
    updaterError += chunk;
  });

  const updaterDone = new Promise((resolve) => {
    updater.once("close", (code) => {
      updaterClosed = true;
      resolve({ code, stderr: updaterError });
    });
  });

  updater.stdin.end(
    `BEGIN;
     SELECT id FROM public.menu_items
       WHERE id = '${IDS.itemB}'::uuid
       FOR UPDATE;
     -- Keep the lock held for a short interval below Supabase's 8s
     -- authenticated statement_timeout so the test measures row-lock
     -- serialization rather than PostgREST statement cancellation.
     SELECT pg_sleep(3);
     UPDATE public.menu_items SET price = 31.50
       WHERE id = '${IDS.itemB}'::uuid;
     COMMIT;`,
  );

  const lockDeadline = Date.now() + 10_000;
  let priceLockHeld = false;
  while (!priceLockHeld && !updaterClosed && Date.now() < lockDeadline) {
    priceLockHeld =
      psql(
        `SELECT count(*) FROM pg_stat_activity
         WHERE application_name = '${lockAppName}'
           AND state = 'active'
           AND query ILIKE '%pg_sleep(3)%'`,
      ) === "1";
    if (!priceLockHeld) await new Promise((resolve) => setTimeout(resolve, 50));
  }

  if (!priceLockHeld) {
    updater.kill("SIGTERM");
    await updaterDone;
    fail(
      "concurrent catalog editor reaches its locked sleep after FOR UPDATE",
      updaterError || "could not observe the editor transaction holding the item row",
    );
  }
  pass("catalog price editor holds FOR UPDATE while its transaction is open");

  let checkoutFinished = false;
  const raceResponse = rpc("submit_order", users.customer2.token, {
    ...payloadB,
    p_request_key: requestKey,
  }).then(
    (value) => {
      checkoutFinished = true;
      return { value };
    },
    (error) => {
      checkoutFinished = true;
      return { error };
    },
  );

  const checkoutDeadline = Date.now() + 4_000;
  let checkoutWaitingForLock = false;
  while (!checkoutWaitingForLock && !checkoutFinished && Date.now() < checkoutDeadline) {
    checkoutWaitingForLock =
      Number(
        psql(
          `SELECT count(*) FROM pg_stat_activity
           WHERE state = 'active'
             AND wait_event_type = 'Lock'
             AND query ILIKE '%submit_order%'`,
        ),
      ) > 0;
    if (!checkoutWaitingForLock && !checkoutFinished) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  const updateResult = await updaterDone;
  const raceResult = await raceResponse;
  assert(
    checkoutWaitingForLock,
    "checkout is observed waiting on a PostgreSQL lock while the catalog row is being edited",
  );
  assert(
    updateResult.code === 0,
    "concurrent catalog price update commits successfully",
    updateResult.stderr.trim(),
  );
  if (raceResult.error) fail("checkout after concurrent catalog update", String(raceResult.error));
  const race = raceResult.value;
  assert(
    race.status === 200 && typeof race.json === "string" && /^[0-9a-f-]{36}$/i.test(race.json),
    "checkout resumes after the concurrent price edit and returns an order",
    `HTTP ${race.status}: ${String(race.text || "").slice(0, 500)}`,
  );

  const savedAmounts = psql(
    `SELECT subtotal::text || '|' || delivery_fee::text || '|' || total::text || '|' ||
      (SELECT unit_price::text FROM public.order_items WHERE order_id = '${race.json}'::uuid)
     FROM public.orders
     WHERE id = '${race.json}'::uuid AND request_key = '${requestKey}'::uuid`,
  );
  assert(
    savedAmounts === "31.5000|6.0000|37.5000|31.5000",
    "checkout snapshots the post-update item price and calculates the matching total",
    savedAmounts,
  );

  psql(`UPDATE public.menu_items SET price = 30.00 WHERE id = '${IDS.itemB}'::uuid`);
  const immutableSnapshot = psql(
    `SELECT unit_price::text FROM public.order_items WHERE order_id = '${race.json}'::uuid`,
  );
  assert(
    immutableSnapshot === "31.5000",
    "restoring the catalog price does not rewrite the historical order snapshot",
    immutableSnapshot,
  );
}

if (process.exitCode) {
  console.error("Integration test failed.");
} else {
  console.log(`ALL LOCAL SUPABASE HTTP INTEGRATION CHECKS PASSED (${passed} assertions)`);
}
