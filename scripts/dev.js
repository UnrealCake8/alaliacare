import { createServer } from "node:http";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { handler } from "../lib/http.js";
import { service } from "../lib/orders.js";
import { config } from "../lib/config.js";
mkdirSync(".local", { recursive: true, mode: 0o700 });
if (!existsSync(".local/token"))
  writeFileSync(".local/token", randomBytes(32).toString("hex"), {
    mode: 0o600,
  });
const token = readFileSync(".local/token", "utf8");
const db = new PGlite(".local/demo");
await db.exec(readFileSync("schema.sql", "utf8"));
const api = handler(
  service(db, config({ MODE: "demo", ORDER_KEY: token, RELAY_TOKEN: token })),
);
createServer((req, res) => {
  if (req.headers.host !== "127.0.0.1:4317") {
    res.writeHead(403);
    return res.end();
  }
  const path = req.url.split("?")[0];
  if (path === "/api/orders") return api(req, res);
  const page = path === "/" ? "index.html" : path.slice(1);
  if (
    !["index.html", "catalogue.json", "style.css", "shop.js"].includes(page)
  ) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader(
    "Content-Type",
    {
      "index.html": "text/html; charset=utf-8",
      "catalogue.json": "application/json",
      "style.css": "text/css",
      "shop.js": "text/javascript",
    }[page],
  );
  res.end(readFileSync("public/" + page));
}).listen(4317, "127.0.0.1", () => console.log("Demo: http://127.0.0.1:4317"));
