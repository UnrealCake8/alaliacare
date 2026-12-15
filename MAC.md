# Mac gateway with Cloudflare Tunnel

Run from the repository root on Node 24. Use npm ci if this is a fresh checkout. Keep dev dependencies installed for embedded PostgreSQL (PGlite). The original npm start simulator and hosted worker are separate. Stop them first. Only run one Mac gateway per queue.

## Demo

1. Run `npm run mac`. Leave this terminal open. This runs the database, gateway and simulated worker together. It generates private credentials once under .local/mac-demo. It ignores the root .env.
2. In another terminal in the repository run `node scripts/mac-sample.js`. Expect a 202 reference and SIMULATION ONLY in the first window. No WhatsApp pairing or messages occur.
3. In [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/) create a tunnel for the Mac, install the macOS connector using the dashboard instructions and keep its credential private. Add a published application route for alaliacare-gateway.jsventures.me using HTTP and 127.0.0.1:4318. Keep the original Host header. Do not forward router ports. The domain must be on your Cloudflare account. Check any existing DNS destination before replacing it.
4. Check https://alaliacare-gateway.jsventures.me/api/health for the service name. This only tests reachability. /api/relay is deliberately unavailable.
5. Copy the demo token on macOS using `sed -n 's/^STOREFRONT_TOKEN=//p' .local/mac-demo/gateway.env | tr -d '[:space:]' | pbcopy`. Paste it into the Lovable server secret STOREFRONT_TOKEN and clear the clipboard. Never send it in chat. Select demo checkout in the shop admin. Mock checkout skips the gateway. Test with a matching SKU and price. Use fictitious details only.

Keep the Mac powered, awake, online and protected. Closing the lid or quitting the gateway can interrupt checkout. Stop with Control+C. Restart with npm run mac. The queue persists across restarts. Payloads expire after 24 hours and references after seven days. Cleanup runs at startup and every 15 minutes while running. Protect the entire .local directory with disk encryption and restrict account access.

## Live activation is separate

Follow the live deployment gates in README.md, including authorisation, privacy review, eligibility, rate limits and Turnstile. Do not route regulated goods or sensitive health data through this service. Review the pinned destination with the pharmacy. Run node relay/check.js after installing the relay dependencies. Use npm run mac -- --live --init to create .local/mac-live/gateway.env. Apply the documented live server and worker settings together in that file. Keep the generated keys stable. The local database replaces DATABASE_URL. No external worker URL is needed. Use the separate live storefront secret only for live checkout.

After approval, npm run mac -- --live starts the dedicated live queue and paired worker. The pairing QR is private. Do not run npm run relay separately. Monitor the terminal for disconnections and review notices. A submitted reference indicates provider submission only. Confirm receipt with the pharmacy before relying on delivery.
