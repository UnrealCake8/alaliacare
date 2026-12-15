import { service } from "./orders.js";
import { config } from "./config.js";
import { handler } from "./http.js";
import { pool } from "./db.js";
export function endpoint(route) {
  let api;
  return async (req, res) => {
    try {
      if (!api) {
        const c = config(process.env);
        api = handler(service(pool(), c), c, route);
      }
      await api(req, res);
    } catch {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Gateway unavailable" }));
    }
  };
}
