import { readFileSync } from "node:fs";
export const catalogue = JSON.parse(
  readFileSync(new URL("../public/catalogue.json", import.meta.url), "utf8"),
);
export const areas = [
  "Al Alia",
  "Al Raqaib 1",
  "Al Raqaib 2",
  "Al Bahia",
  "Collect at the pharmacy",
];
export function config(env) {
  const mode = env.MODE || "demo",
    live = mode === "live";
  if (!["live", "demo"].includes(mode)) throw Error("Invalid mode");
  const allowed = live
    ? (env.APPROVED_PRODUCTS || "").split(",").filter(Boolean)
    : catalogue.filter((x) => x[4]).map((x) => x[3]);
  if (
    live &&
    (!allowed.length ||
      allowed.some((id) => !catalogue.some((x) => x[3] === id && x[4])) ||
      !env.TURNSTILE_SITE_KEY ||
      !env.TURNSTILE_SECRET ||
      !env.SHOP_HOST ||
      env.PHARMACY_APPROVED !== "yes")
  )
    throw Error("Live checkout is locked");
  if (
    !/^[a-f0-9]{64}$/.test(env.ORDER_KEY || "") ||
    !env.RELAY_TOKEN ||
    env.RELAY_TOKEN.length < 32
  )
    throw Error("Configure order encryption and worker token");
  return {
    mode,
    live,
    store: "al-alia-care",
    allowed,
    key: Buffer.from(env.ORDER_KEY, "hex"),
    token: env.RELAY_TOKEN,
    siteKey: live ? env.TURNSTILE_SITE_KEY : null,
    verify: async (token) => {
      const res = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          body: new URLSearchParams({
            secret: env.TURNSTILE_SECRET,
            response: token,
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const data = await res.json();
      return (
        data.success === true &&
        data.hostname === env.SHOP_HOST &&
        data.action === "order"
      );
    },
  };
}
