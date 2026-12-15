# Al Alia Care • JS Ventures WhatsApp gateway

[Run the gateway, database and relay together on a Mac](MAC.md)

Backend only. Lovable hosts the separate storefront. Its server function submits an order to the gateway, which validates the price and stores an encrypted request in Postgres. A Node process on the JS Ventures computer polls the queue and forwards the request to the pharmacy. Customers pay the pharmacy in cash. No checkout UI or static website is served here.

**Planned origin** https://alaliacare-gateway.jsventures.me

[Copy the integration prompt into Lovable](LOVABLE.md).

## Local simulation on Node 24

Run npm ci, then npm test. Start npm start in terminal one. Run npm run sample in terminal two, then npm run relay. The worker prints a simulated message. Use npm run relay -- --once to process at most one job. No WhatsApp account, hosted database or .env required. The local gateway uses a separate demo-only PGlite database and generated secrets under .local. Local URL is http://127.0.0.1:4317. The simulator never forwards live data.

## Routes

| Method | Path | Credentials | Purpose |
|---|---|---|---|
| GET | /api/health | Public | Process liveness only. Does not confirm database or WhatsApp access. |
| GET | /api/orders | STOREFRONT_TOKEN | Mode, siteKey, areas, product names, SKU paths, prices in fils and checkout eligibility |
| POST | /api/orders | STOREFRONT_TOKEN | Validated order. Returns HTTP 202 with reference and mode. See LOVABLE.md for the contract. |
| POST | /api/relay | RELAY_TOKEN | Private worker operations claim, begin, ack and review |

Use a Bearer token over HTTPS. No browser CORS access is needed. Never give the storefront the worker token or database URL. No endpoint accepts arbitrary messages or recipient numbers. Failures include 400 validation, 401 wrong token, 403 verification, 409 mode/price/ID conflicts, 415 media type and 503 unavailable.

## Hosted demo setup (not deployed)

1. Run schema.sql once as administrator in private PostgreSQL or Supabase. Keep jsv_private out of exposed schemas. Grant the runtime role only USAGE on this schema plus SELECT, INSERT, UPDATE and DELETE on its requests table. Schedule cleanup.sql with pg_cron if available.
2. Import this repository root as a Vercel Other project with Node 24, no frontend build or output directory override. Assign alaliacare-gateway.jsventures.me and configure the DNS record supplied by the host. Permit authenticated server-to-server requests to the API. Use separate credentials for each environment.
3. Set the gateway's server environment variables DATABASE_URL (TLS pooler), MODE=demo, ORDER_KEY, RELAY_TOKEN and STOREFRONT_TOKEN. Generate three distinct 64-character hex secrets using openssl rand -hex 32 three times. If required set DB_CA to the CA PEM. Keep ORDER_KEY stable while jobs are pending. Never expose it to the worker or website.
4. Set STOREFRONT_TOKEN in the Lovable server function only. Verify the health route and authenticated GET before enabling gateway demo mode. The static price list in lib/prices.json is a snapshot for server validation, not an inventory feed. Review prices and eligibility before launch.
5. On the relay computer copy .env.example to .env and set RELAY_TOKEN. Keep MODE=demo to test. Run npm run relay. The computer must be online to forward requests. npm start is only the local simulator.

## Live deployment gates

Obtain pharmacy authorisation and verify product eligibility, platform terms, data protection, retention and consent before activation. Baileys is unofficial and automated use risks restrictions. Exclude regulated products, medicines, healthcare items and any sensitive health data. The gateway's 631-item price snapshot includes 46 enquiry-only products. Live forwarding additionally requires an explicit allowlist of reviewed items. Do not enable live processing unless permitted.

Set the server to MODE=live, PHARMACY_APPROVED=yes and APPROVED_PRODUCTS (comma-separated approved SKU paths, exact trailing slashes, no extra spaces). Set SHOP_HOST to the actual Lovable storefront hostname, not the gateway. Configure TURNSTILE_SITE_KEY and TURNSTILE_SECRET for that hostname and the order action. Add edge rate limits, monitoring, scheduled cleanup and a customer-facing privacy notice.

On the worker computer use npm ci --prefix relay and node relay/check.js. Only when ready to send, configure .env with MODE=live, PROVIDER=baileys, PHARMACY_APPROVED=yes and JSV_FROM set to the authorised linked number in international digits. The pharmacy number is pinned. Start npm run relay and pair through WhatsApp Linked Devices. Keep QR codes and ~/.jsv-alalia private on encrypted storage. Run only one worker per session. Unlink the device to revoke access.

## Recovery

Identical request IDs and bodies reuse their reference. New IDs can create new orders. After 90 seconds an abandoned claim can be reclaimed. An uncertain send goes to review after two minutes or on send failure. Acknowledgement means submitted, not delivered.

Inspect references without viewing customer details:

    SELECT ref, state, created_at FROM jsv_private.requests
    WHERE store='al-alia-care' AND mode='live' ORDER BY created_at DESC;

For review rows, check the exact reference in the linked conversation. Only if confirmed unsent should an operator requeue that individual row and clear its lease and deadline. If sent, mark submitted and remove the payload. AES-256-GCM protects queued contents. On acknowledgement the payload is erased. Polls expire pending data older than 24 hours and delete records after seven days. Schedule cleanup independently for offline periods. WhatsApp copies and backups have separate retention policies.
