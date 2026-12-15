import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { JSDOM } from "jsdom";
import { normalize, service } from "../lib/orders.js";
import { catalogue, config } from "../lib/config.js";
import { processOne } from "../relay/worker.js";
const env = { ORDER_KEY: "a".repeat(64), RELAY_TOKEN: "b".repeat(48) };
const c = config(env),
  db = new PGlite(),
  run = service(db, c);
const call = (op, data = {}) =>
  run(op, { mode: "demo", ...data }, "Bearer " + c.token);
const body = () => ({
  id: randomUUID(),
  area: "Al Bahia",
  items: [{ sku: catalogue[168][3], qty: 2 }],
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
    { items: [{ sku: catalogue[167][3], qty: 1 }] },
    { items: [{ sku: catalogue[168][3], qty: -1 }] },
  ])
    assert.throws(() => normalize({ ...body(), ...change }, c));
});
test("live requires approval, permits only reviewed items and normalizes phone", () => {
  assert.throws(() => config({ ...env, MODE: "live" }));
  const live = config({
    ...env,
    MODE: "live",
    SHOP_HOST: "example.test",
    APPROVED_PRODUCTS: catalogue[168][3],
    PHARMACY_APPROVED: "yes",
    TURNSTILE_SECRET: "demo",
    TURNSTILE_SITE_KEY: "test",
  });
  const b = { ...body(), name: "Test", phone: "0500000000" };
  assert.equal(normalize(b, live).phone, "+971500000000");
  assert.throws(() =>
    normalize(
      { ...b, items: [{ sku: catalogue[169][3], qty: 1 }], total: 700 },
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
test("checkout → queue → simulated pickup with no external messaging", async () => {
  const { window: w } = new JSDOM(readFileSync("public/index.html", "utf8"), {
    runScripts: "outside-only",
  });
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  const responses = [];
  w.fetch = async (url, opts) => {
    const data =
      url === "/catalogue.json"
        ? catalogue
        : opts
          ? await run("order", JSON.parse(opts.body))
          : await run("config");
    responses.push(url);
    return { ok: true, json: async () => data };
  };
  w.eval(readFileSync("public/shop.js", "utf8"));
  const wait = () => new Promise((r) => setTimeout(r, 60));
  await wait();
  const q = (s) => w.document.querySelector(s);
  q('[data-plus="0"]').click();
  q("#open").click();
  q("#area").selectedIndex = 5;
  q("#area").onchange();
  q("#review").click();
  q("[name=consent]").click();
  q("#submit").click();
  await wait();
  assert.equal(q("#panelTitle").textContent, "Demo queued");
  assert.equal(q("#count").textContent, "0");
  assert(
    responses.every((u) => u === "/catalogue.json" || u === "/api/orders"),
  );
  let output;
  await processOne(call, async (msg) => (output = msg));
  assert.match(output, /cash at pickup/);
  assert.match(output, /AED 148.00/);
  w.close();
});
