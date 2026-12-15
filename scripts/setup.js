import { pool } from "../lib/db.js";
import { readFileSync } from "node:fs";
const db = pool();
try {
  await db.query(readFileSync("schema.sql", "utf8"));
  console.log("Queue ready");
} finally {
  await db.end();
}
