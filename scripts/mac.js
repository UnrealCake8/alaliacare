import { createServer } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { config } from "../lib/config.js";
import { service } from "../lib/orders.js";
import { handler } from "../lib/http.js";
import health from "../api/health.js";
import { processOne } from "../relay/worker.js";

process.umask(0o077);
const live = process.argv.includes("--live");
const mode = live ? "live" : "demo";
const dir = ".local/mac-" + mode;
mkdirSync(dir, { recursive: true, mode: 0o700 });
const path = dir + "/gateway.env";
const secret = () => randomBytes(32).toString("hex");
if (!existsSync(path)) {
  if (existsSync(dir + "/pg"))
    throw Error("Restore the matching gateway.env before opening this queue");
  writeFileSync(
    path,
    [
      "MODE=" + mode,
      "ORDER_KEY=" + secret(),
      "STOREFRONT_TOKEN=" + secret(),
      "RELAY_TOKEN=" + secret(),
      "PHARMACY_APPROVED=no",
      "PROVIDER=console",
      "PHARMACY_TO=971581858707",
      "JSV_FROM=",
      "APPROVED_PRODUCTS=",
      "TURNSTILE_SITE_KEY=",
      "TURNSTILE_SECRET=",
      "SHOP_HOST=",
      "",
    ].join("\n"),
    { flag: "wx", mode: 0o600 },
  );
}
const env = parseEnv(readFileSync(path, "utf8"));
if (env.MODE !== mode) throw Error("Mode mismatch");
if (process.argv.includes("--init")) {
  console.log("Configuration ready in", path);
  process.exit(0);
}
const c = config(env);
if (
  live &&
  (env.PROVIDER !== "baileys" ||
    env.PHARMACY_TO !== "971581858707" ||
    !/^9715\d{8}$/.test(env.JSV_FROM || "") ||
    env.JSV_FROM === env.PHARMACY_TO)
)
  throw Error("Check provider and sender/recipient settings");
let orders;
const server = createServer(
  { requestTimeout: 15000, headersTimeout: 10000 },
  (req, res) => {
    if (
      !["127.0.0.1:4318", "alaliacare-gateway.jsventures.me"].includes(
        req.headers.host,
      )
    ) {
      res.writeHead(403);
      return res.end();
    }
    if (!orders) {
      res.writeHead(503);
      return res.end();
    }
    const route = req.url.split("?")[0];
    if (route === "/api/health") return health(req, res);
    if (route === "/api/orders") return orders(req, res);
    res.writeHead(404);
    res.end();
  },
);
// Acquire the exclusive port before opening the single-process database.
server.listen(4318, "127.0.0.1");
await once(server, "listening");
const db = new PGlite(dir + "/pg");
await db.exec(readFileSync("schema.sql", "utf8"));
async function purge() {
  await db.exec(`UPDATE jsv_private.requests SET state='expired',payload=null
 WHERE payload IS NOT NULL AND created_at < now()-interval '24 hours';
 DELETE FROM jsv_private.requests WHERE created_at < now()-interval '7 days';`);
}
await purge();
const run = service(db, c);
const call = (op, data) => run(op, { ...data, mode }, "Bearer " + c.token);
const send = live
  ? await (await import("../relay/whatsapp.js")).connect(env)
  : async (text) => console.log("SIMULATION ONLY\n" + text);
orders = handler(run, c, "orders");
console.log("Mac gateway", mode, "http://127.0.0.1:4318/api/health");
let nextPurge = Date.now() + 900000,
  stopping = false,
  timer,
  pending;
async function tick() {
  try {
    if (Date.now() >= nextPurge) {
      await purge();
      nextPurge = Date.now() + 900000;
    }
    if (!send.ready || send.ready()) {
      const result = await processOne(call, send);
      if (result.ref) console.log(result.ref, result.state);
      if (result.review) console.warn("Review needed:", result.review);
    }
  } catch {
    console.error("Queue operation failed. Check local storage and relay.");
  }
  if (!stopping)
    timer = setTimeout(() => {
      pending = tick();
    }, 3000);
}
pending = tick();
async function stop() {
  if (stopping) return;
  stopping = true;
  clearTimeout(timer);
  await Promise.all([pending, new Promise((resolve) => server.close(resolve))]);
  await db.close();
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
