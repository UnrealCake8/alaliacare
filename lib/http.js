import { timingSafeEqual, createHash } from "node:crypto";
import { catalogue, areas } from "./config.js";
const hash = (s) => createHash("sha256").update(s).digest();
export function handler(run, c, route) {
  return async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    const send = (status, data) => {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    };
    try {
      const storefront = route === "orders";
      const auth = req.headers.authorization || "";
      if (
        !timingSafeEqual(
          hash(auth),
          hash("Bearer " + (storefront ? c.storefront : c.token)),
        )
      )
        return send(401, { error: "Unauthorized" });
      if (storefront && req.method === "GET")
        return send(200, {
          mode: c.mode,
          areas,
          siteKey: c.siteKey,
          products: catalogue.map(({ sku, name, fils, eligible }) => ({
            sku,
            name,
            fils,
            eligible: eligible && c.allowed.includes(sku),
          })),
        });
      if (req.method !== "POST")
        return send(405, { error: "Method not allowed" });
      if (
        req.method !== "POST" ||
        req.headers["content-type"]?.split(";")[0] !== "application/json"
      )
        return send(415, { error: "JSON required" });
      let b = req.body;
      if (!b) {
        let raw = "";
        req.setEncoding("utf8");
        for await (const part of req) {
          raw += part;
          if (raw.length > 16000) return send(413, { error: "Too large" });
        }
        try {
          b = JSON.parse(raw);
        } catch {
          return send(400, { error: "Invalid JSON" });
        }
      }
      if (!b || typeof b !== "object" || JSON.stringify(b).length > 16000)
        return send(400, { error: "Invalid request" });
      if (b.mode !== c.mode)
        return send(409, { error: "Gateway mode mismatch" });
      if (storefront) {
        const keys = [
          "mode",
          "id",
          "items",
          "area",
          "consent",
          "total",
          ...(c.live ? ["name", "phone", "challenge"] : []),
        ];
        if (
          Object.keys(b).some((k) => !keys.includes(k)) ||
          !Array.isArray(b.items) ||
          b.items.some(
            (i) =>
              !i ||
              typeof i !== "object" ||
              Object.keys(i).some((k) => !["sku", "qty"].includes(k)),
          )
        )
          return send(400, { error: "Invalid order fields" });
        return send(202, await run("order", b));
      }
      if (!["claim", "begin", "ack", "review"].includes(b.op))
        return send(400, { error: "Invalid relay operation" });
      send(200, await run(b.op, b, auth));
    } catch (e) {
      const code = [400, 401, 403, 409].includes(e.status) ? e.status : 503;
      send(code, {
        error:
          code === 503
            ? "Ordering temporarily unavailable. Please retry later."
            : e.message,
      });
    }
  };
}
