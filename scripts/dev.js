import { createServer } from "node:http";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { handler } from "../lib/http.js";
import { service } from "../lib/orders.js";
import { config } from "../lib/config.js";
import health from "../api/health.js";
mkdirSync(".local", { recursive: true, mode: 0o700 });
function secret(key) {
  const file = ".local/" + key;
  if (!existsSync(file))
    writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  return readFileSync(file, "utf8");
}
const db = new PGlite(".local/gateway-demo");
await db.exec(readFileSync("schema.sql", "utf8"));
const c = config({
  MODE: "demo",
  ORDER_KEY: secret("key"),
  RELAY_TOKEN: secret("token"),
  STOREFRONT_TOKEN: secret("storefront"),
});
const run = service(db, c);
const routes = new Map([
  ["/", health],
  ["/api/health", health],
  ["/api/orders", handler(run, c, "orders")],
  ["/api/relay", handler(run, c, "relay")],
]);
createServer((req, res) => {
  if (req.headers.host !== "127.0.0.1:4317") {
    res.writeHead(403);
    return res.end();
  }
  const fn = routes.get(req.url.split("?")[0]);
  if (fn) return fn(req, res);
  res.writeHead(404);
  res.end();
}).listen(4317, "127.0.0.1", () =>
  console.log("Demo gateway: http://127.0.0.1:4317/api/health"),
);
