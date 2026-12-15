import { service } from "../lib/orders.js";
import { config } from "../lib/config.js";
import { handler } from "../lib/http.js";
import { pool } from "../lib/db.js";
let endpoint;
export default async function orders(req, res) {
  try {
    endpoint ??= handler(service(pool(), config(process.env)));
    await endpoint(req, res);
  } catch {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Checkout is not configured." }));
  }
}
