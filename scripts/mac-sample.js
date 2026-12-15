import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const r = await fetch("http://127.0.0.1:4318/api/orders", {
  method: "POST",
  redirect: "error",
  headers: {
    "Content-Type": "application/json",
    Authorization:
      "Bearer " +
      readFileSync(".local/mac-demo/gateway.env", "utf8").match(
        /^STOREFRONT_TOKEN=([a-f0-9]{64})$/m,
      )[1],
  },
  body: JSON.stringify({
    id: randomUUID(),
    mode: "demo",
    area: "Al Bahia",
    consent: true,
    items: [{ sku: "mother-baby/chubs-baby-sensiti-wipes-40-pack/", qty: 2 }],
    total: 2200,
  }),
});
console.log(r.status, await r.json());
if (!r.ok) process.exitCode = 1;
