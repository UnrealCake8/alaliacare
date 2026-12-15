# Al Alia Care • JSV Market relay

Private prototype. The web server queues an order, and a Node process on your own computer checks the queue and submits a single WhatsApp message to the pharmacy. The customer does not need WhatsApp. The pharmacy confirms availability, delivery details and payment with the customer. No card handling or new pharmacy dashboard.

## Try it without an account

Use Node 24. From the repository root run:

    npm ci
    npm test
    npm start

Open http://127.0.0.1:4317 and add an item. Pick an area or collection and queue a demo request. In a second terminal in the same folder run:

    npm run relay

The message appears in that terminal. Stop either command with Ctrl+C. For one poll use `npm run relay -- --once`. To test offline behaviour, stop only the relay, place a demo request, and restart the relay. Demo uses fictional contact information, persists its database in .local and never connects to WhatsApp. The computer must be on and connected for real-time forwarding.

## Boundaries

- The storefront is a snapshot of 631 products. Images load from third parties. Verify catalogue rights, prices, availability and images before launch. There is no inventory sync. The 46 enquiry-only products cannot enter checkout.
- Demo baskets can contain any cart-enabled product. Live checkout starts with no approved items. Review each product for merchant and messaging eligibility before allowing its exact catalogue path. Exclude regulated goods, healthcare items, prescriptions and any basket revealing sensitive health information. The product list is not a regulatory classification.
- Baileys is an unofficial linked-device client. Automated use may put the account at risk. Review the current WhatsApp Business policy, merchant authorisation, customer consent, privacy, data location, retention and messaging terms before processing real orders. Keep demo mode if approval or eligibility is uncertain. No bulk outreach. The user and recipient cannot be selected by website visitors.
- Live requests include first name, UAE mobile, delivery area or pickup, item names, quantities and amount. No notes, precise address, prescription, card details or uploads. The pharmacy collects the exact address directly. The website receipt means queued, never accepted, paid or delivered.

## Hosted queue (optional)

1. Run schema.sql once in a private Postgres/Supabase database as an administrator. Leave jsv_private out of exposed schemas. Grant a dedicated runtime role USAGE on that schema and SELECT, INSERT, UPDATE, DELETE on jsv_private.requests only. Use TLS and a pooler appropriate for serverless functions. Optional cleanup.sql is for pg_cron.
2. Import the repository root into Vercel as Other, with static public output and Node 24 functions. Keep the deployment private until approved. The API needs DATABASE_URL (runtime role), ORDER_KEY (64 random hex characters), RELAY_TOKEN (a separate random secret at least 32 characters), and MODE=demo. Generate each secret independently with `openssl rand -hex 32`. If needed set DB_CA to the database certificate authority PEM. Never put secrets in public/ or browser settings.
3. For the remote simulator set MODE=demo, RELAY_URL=https://your-host and RELAY_TOKEN in a local .env. The relay only needs HTTPS access to /api/orders. Do not give it database credentials. Use the remote storefront for this test. npm start always uses its own local demo database.
4. After approval only, configure the server with MODE=live, PHARMACY_APPROVED=yes, APPROVED_PRODUCTS (comma-separated catalogue paths including trailing slashes, no spaces), SHOP_HOST (domain only), TURNSTILE_SITE_KEY and TURNSTILE_SECRET. Configure Cloudflare Turnstile for that hostname. Add edge rate limits and scheduled cleanup before accepting real traffic. Keep preview and production databases and keys separate. Confirm a privacy notice and customer support process. Never expose a production queue to untrusted previews.
5. On the relay computer run `npm ci --prefix relay` to install the separate adapter. Verify native SQLite support with `cd relay && node check.js`. From the repository root configure .env from .env.example. Set the actual authorised JS Ventures linked number, digits only, for JSV_FROM. The pharmacy number is pinned. Set MODE=live, PHARMACY_APPROVED=yes and PROVIDER=baileys only when ready to send. Start npm run relay and pair the correct account using WhatsApp Linked Devices. Protect the QR code and ~/.jsv-alalia on an encrypted disk. Never share or commit them. Run only one worker per linked session. Revoke the linked device to stop access. A future provider can implement the same send(text) interface in relay/run.js.

## Operations

The API validates SKUs, quantities, consent and server prices. AES-256-GCM encrypts queued contents. Keep ORDER_KEY stable until pending requests are resolved. POST retries with the same request ID and payload return the same reference. A fresh checkout after a reload may create another request.

A claimed job can be reclaimed after 90 seconds if sending never started. An uncertain send is quarantined rather than automatically replayed. Inspect state and reference only in the private database:

    SELECT ref, state, created_at FROM jsv_private.requests
    WHERE store='al-alia-care' AND mode='live' ORDER BY created_at DESC;

For review, check the exact reference in the authorised sender's conversation. Only after confirming no message was sent may an operator change that specific review row to queued, clearing lease and deadline. If sent, set submitted and erase payload. A submitted message is not proof of delivery. Polls expire pending data after 24 hours and delete records after seven days. Schedule cleanup even while offline. WhatsApp copies, third-party logs and backups have separate retention policies.

No live account, database, deployment, or authorisation is bundled.
