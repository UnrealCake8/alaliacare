import { readFileSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { processOne } from "./worker.js";
const env = process.env,
  mode = env.MODE || "demo";
if (!["demo", "live"].includes(mode)) throw Error("Bad mode");
const url = new URL("/api/relay", env.RELAY_URL || "http://127.0.0.1:4317");
const local = url.origin === "http://127.0.0.1:4317";
if (!local && url.origin !== "https://alaliacare-gateway.jsventures.me")
  throw Error("Unexpected gateway origin");
const token = local ? readFileSync(".local/token", "utf8") : env.RELAY_TOKEN;
if (!token || token.length < 32) throw Error("Missing worker credentials");
const call = async (op, data = {}) => {
  const r = await fetch(url, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ ...data, op, mode }),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error("Queue returned " + r.status);
  return r.json();
};
let send = (text) => console.log("SIMULATION ONLY\n" + text);
if (mode === "live") {
  if (
    local ||
    env.PROVIDER !== "baileys" ||
    env.PHARMACY_APPROVED !== "yes" ||
    env.PHARMACY_TO !== "971581858707" ||
    !/^9715\d{8}$/.test(env.JSV_FROM || "") ||
    env.JSV_FROM === env.PHARMACY_TO
  )
    throw Error(
      "Check live provider, consent, origin and sender/recipient settings",
    );
  send = await (await import("./whatsapp.js")).connect(env);
}
console.log("JSV relay running:", mode);
let failures = 0;
do {
  if (send.ready && !send.ready()) {
    await pause(2000);
    continue;
  }
  try {
    const result = await processOne(call, send);
    failures = 0;
    if (result.ref) console.log(result.ref, result.state);
    if (result.review)
      console.warn("Requests requiring manual review:", result.review);
  } catch {
    failures++;
    console.error(
      "Queue unreachable or lease uncertain. Check configuration and queue status.",
    );
  }
  if (process.argv.includes("--once")) {
    if (failures) process.exitCode = 1;
    break;
  }
  await pause(Math.min(60000, 5000 * 2 ** failures));
} while (true);
