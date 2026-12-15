import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

import { normalize, service } from "../lib/orders.js";
import { catalogue, config } from "../lib/config.js";
import { processOne } from "../relay/worker.js";
const env = {
  STOREFRONT_TOKEN: "c".repeat(48),
  ORDER_KEY: "a".repeat(64),
  RELAY_TOKEN: "b".repeat(48),
};
const c = config(env),
  db = new PGlite(),
  run = service(db, c);
const call = (op, data = {}) =>
  run(op, { mode: "demo", ...data }, "Bearer " + c.token);
const body = () => ({
  id: randomUUID(),
  area: "Al Bahia",
  items: [{ sku: catalogue[168].sku, qty: 2 }],
  total: 2200,
  consent: true,
});
before(async () => {
  await db.exec(readFileSync("schema.sql", "utf8"));
});
after(async () => db.close());
test("reject missing consent, client prices, invalid units and enquiry-only items", () => {
  for (const change of [
    { consent: false },
    { total: 1 },
    { area: "Other" },
    { items: [{ sku: catalogue[167].sku, qty: 1 }] },
    { items: [{ sku: catalogue[168].sku, qty: -1 }] },
  ])
    assert.throws(() => normalize({ ...body(), ...change }, c));
});
test("live requires approval, permits only reviewed items and normalizes phone", () => {
  assert.throws(() => config({ ...env, MODE: "live" }));
  const live = config({
    ...env,
    MODE: "live",
    SHOP_HOST: "example.test",
    APPROVED_PRODUCTS: catalogue[168].sku,
    PHARMACY_APPROVED: "yes",
    TURNSTILE_SECRET: "demo",
    TURNSTILE_SITE_KEY: "test",
  });
  const b = { ...body(), name: "Test", phone: "0500000000" };
  assert.equal(normalize(b, live).phone, "+971500000000");
  assert.throws(() =>
    normalize(
      { ...b, items: [{ sku: catalogue[169].sku, qty: 1 }], total: 700 },
      live,
    ),
  );
});
test("worker authentication and mode boundaries", async () => {
  await assert.rejects(run("claim", { mode: "demo" }));
  await assert.rejects(call("claim", { mode: "live" }));
});
test("concurrent duplicates create one encrypted order and a single claim", async () => {
  const b = body(),
    results = await Promise.all([run("order", b), run("order", b)]);
  assert.equal(results[0].reference, results[1].reference);
  await assert.rejects(run("order", { ...b, area: "Al Alia" }));
  const { rows } = await db.query("SELECT payload FROM jsv_private.requests");
  assert.equal(rows.length, 1);
  assert(!rows[0].payload.includes("Al Bahia"));
  const { job } = await call("claim");
  assert.equal((await call("claim")).job, null);
  await assert.rejects(call("begin", { ref: job.ref, lease: randomUUID() }));
  await db.exec(
    "UPDATE jsv_private.requests SET deadline=now()-interval '1 minute'",
  );
  let output;
  const r = await processOne(call, async (msg) => (output = msg));
  assert.equal(r.state, "submitted");
  assert.match(output, /AED 22.00/);
  assert.match(output, /cash on delivery/);
  assert.equal(
    (await db.query("SELECT payload FROM jsv_private.requests")).rows[0]
      .payload,
    null,
  );
  assert.equal((await run("order", b)).reference, r.ref);
});
test("ambiguous send moves to review without automatic replay", async () => {
  await run("order", body());
  const r = await processOne(call, async () => {
    throw Error("timeout");
  });
  assert.equal(r.state, "review");
  assert.equal((await call("claim")).review, 1);
});

import { createServer } from "node:http";
import { handler } from "../lib/http.js";
import health from "../api/health.js";
test("HTTP gateway isolates storefront and worker and queues pickup", async (t) => {
  const orders = handler(run, c, "orders"),
    relay = handler(run, c, "relay");
  const server = createServer((req, res) =>
    (req.url === "/api/health"
      ? health
      : req.url === "/api/orders"
        ? orders
        : relay)(req, res),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const send = (route, token, payload) =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/" + route, {
      method: payload ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  assert.equal((await send("health", "")).status, 200);
  assert.equal((await send("orders", "")).status, 401);
  assert.equal((await send("orders", c.token)).status, 401);
  const remote = await (await send("orders", c.storefront)).json();
  assert.equal(remote.products.length, 631);
  assert.equal(remote.products.filter((p) => p.eligible).length, 585);
  const request = { ...body(), mode: "demo", area: "Collect at the pharmacy" };
  assert.equal(
    (await send("orders", c.storefront, { ...request, op: "claim" })).status,
    400,
  );
  assert.equal(
    (await send("orders", c.storefront, { ...request, mode: "live" })).status,
    409,
  );
  assert.equal(
    (
      await send("orders", c.storefront, {
        ...request,
        phone: "no contact allowed",
      })
    ).status,
    400,
  );
  assert.equal(
    (await send("relay", c.storefront, { op: "claim", mode: "demo" })).status,
    401,
  );
  const response = await send("orders", c.storefront, request);
  assert.equal(response.status, 202);
  const result = await response.json();
  assert.equal(
    result.reference,
    (await (await send("orders", c.storefront, request)).json()).reference,
  );
  const worker = async (op, receipt) => {
    const r = await send("relay", c.token, { op, ...receipt, mode: "demo" });
    assert.equal(r.status, 200);
    return r.json();
  };
  let output;
  const ack = await processOne(worker, async (text) => (output = text));
  assert.equal(ack.ref, result.reference);
  assert.match(output, /cash at pickup/);
  assert.equal((await worker("claim")).job, null);
});
