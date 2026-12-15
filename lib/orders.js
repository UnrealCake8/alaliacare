import {
  randomUUID,
  createHmac,
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { catalogue, areas } from "./config.js";
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const digest = (s) => createHash("sha256").update(s).digest();
const seal = (key, raw, aad) => {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(aad));
  return Buffer.concat([iv, c.update(raw), c.final(), c.getAuthTag()]).toString(
    "base64",
  );
};
function open(key, value, aad) {
  const b = Buffer.from(value, "base64"),
    d = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(b.subarray(-16));
  return JSON.parse(
    Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString(),
  );
}
function check(
  condition,
  message = "Check the request details.",
  status = 400,
) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
export function normalize(input, c) {
  const { id, area, items, consent } = input;
  check(
    typeof id === "string" &&
      uuid.test(id) &&
      areas.includes(area) &&
      consent === true &&
      Array.isArray(items) &&
      items.length > 0 &&
      items.length <= 20,
  );
  const name = c.live ? String(input.name || "").trim() : "Demo customer",
    phone = c.live
      ? String(input.phone || "")
          .replace(/[ ()-]/g, "")
          .replace(/^0/, "+971")
      : "+971 5X XXX XXXX";
  check(
    !c.live ||
      (/^[\p{L}\p{M} '-]{2,50}$/u.test(name) && /^\+9715\d{8}$/.test(phone)),
    "Enter a first name and a valid UAE mobile number.",
  );
  let total = 0;
  const seen = new Set();
  const lines = items.map((x) => {
    const p = catalogue.find((a) => a.sku === x?.sku);
    check(
      p && p.eligible && c.allowed.includes(x.sku) && !seen.has(x.sku),
      "An item is unavailable for this checkout.",
    );
    check(
      Number.isInteger(x.qty) && x.qty > 0 && x.qty <= 20,
      "Choose 1 to 20 of each item.",
    );
    seen.add(x.sku);
    const amount = p.fils * x.qty;
    total += amount;
    return { name: p.name, qty: x.qty, amount };
  });
  check(
    input.total === total,
    "The price has changed. Reload the shop and check your basket.",
    409,
  );
  return {
    name,
    phone,
    area,
    lines,
    total,
    pickup: area === areas[4],
    consentVersion: 1,
  };
}
export function service(db, c) {
  const scope = [c.store, c.mode],
    where = "store=$1 AND mode=$2";
  const query = async (sql, args = []) =>
    (await db.query(sql, [...scope, ...args])).rows[0];
  return async (op, b = {}, auth = "") => {
    if (op === "config")
      return {
        mode: c.mode,
        siteKey: c.siteKey,
        approved: c.live ? c.allowed : null,
      };
    if (op === "order") {
      const order = normalize(b, c),
        raw = JSON.stringify(order),
        hash = createHmac("sha256", c.key)
          .update(b.id + raw)
          .digest("hex");
      const lookup = () =>
        query(
          "SELECT ref,fingerprint FROM jsv_private.requests WHERE " +
            where +
            " AND id=$3",
          [b.id],
        );
      let row = await lookup();
      if (!row) {
        if (c.live)
          check(
            typeof b.challenge === "string" && (await c.verify(b.challenge)),
            "Please repeat the verification.",
            403,
          );
        const ref = randomUUID();
        row =
          (await query(
            "INSERT INTO jsv_private.requests(store,mode,id,ref,fingerprint,payload) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING ref,fingerprint",
            [b.id, ref, hash, seal(c.key, raw, scope.join(":") + ref)],
          )) || (await lookup());
      }
      check(
        row.fingerprint === hash,
        "Order reference already used. Check your previous request.",
        409,
      );
      return { reference: row.ref, mode: c.mode };
    }
    check(
      timingSafeEqual(digest(auth), digest("Bearer " + c.token)),
      "Unauthorized",
      401,
    );
    check(b.mode === c.mode, "Relay mode mismatch", 409);
    if (op === "claim") {
      await query(
        "DELETE FROM jsv_private.requests WHERE " +
          where +
          " AND created_at<now()-interval '7 days'",
      );
      await query(
        "UPDATE jsv_private.requests SET state='expired',payload=NULL WHERE " +
          where +
          " AND payload IS NOT NULL AND created_at<now()-interval '24 hours'",
      );
      await query(
        "UPDATE jsv_private.requests SET state='review' WHERE " +
          where +
          " AND state='sending' AND deadline<now()",
      );
      const lease = randomUUID();
      const row = await query(
        "UPDATE jsv_private.requests SET state='claimed',lease=$3,deadline=now()+interval '90 seconds' WHERE ref=(SELECT ref FROM jsv_private.requests WHERE " +
          where +
          " AND (state='queued' OR (state='claimed' AND deadline<now())) ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING ref,payload",
        [lease],
      );
      if (!row)
        return {
          job: null,
          review: (
            await query(
              "SELECT count(*)::int AS n FROM jsv_private.requests WHERE " +
                where +
                " AND state='review'",
            )
          ).n,
        };
      return {
        job: {
          ref: row.ref,
          lease,
          order: open(c.key, row.payload, scope.join(":") + row.ref),
        },
      };
    }
    check(uuid.test(b.ref) && uuid.test(b.lease));
    const updates = {
      begin: "state='sending',deadline=now()+interval '2 minutes'",
      ack: "state='submitted',payload=NULL,submitted_at=now()",
      review: "state='review'",
    };
    check(Object.hasOwn(updates, op));
    const row = await query(
      "UPDATE jsv_private.requests SET " +
        updates[op] +
        " WHERE " +
        where +
        " AND ref=$3 AND lease=$4 AND " +
        (op === "begin"
          ? "state='claimed' AND deadline>now()"
          : "state='sending'") +
        " RETURNING ref",
      [b.ref, b.lease],
    );
    check(row, "Lease no longer active", 409);
    return { ok: true };
  };
}
