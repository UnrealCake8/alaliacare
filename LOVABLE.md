Keep the Al Alia Care Pharmacy storefront you’re building. Integrate checkout with a separate JS Ventures WhatsApp gateway. Preserve the current design, product images, search, cart, mobile experience and languages. Do not build another gateway, connect to WhatsApp directly, use wa.me for checkout, or add online payments.

The gateway is not deployed yet. Start in an explicitly labelled local mock mode using fictional contacts and two or three sample baskets. Never collect personal information in mock or demo mode. Provide a separate server-controlled gateway mode. Never silently fall back to simulated success on a failed request.

Use a Lovable Cloud or Supabase Edge Function for all gateway calls. Base URL https://alaliacare-gateway.jsventures.me. Store STOREFRONT_TOKEN only in the server function secret manager, never in frontend code, a VITE variable, logs or chat. Send Authorization: Bearer <STOREFRONT_TOKEN>. Never request the relay token or WhatsApp credentials. Restrict the function to our storefront origins, validate fields, rate-limit requests, and never log customer data. Only GET and POST the fixed /api/orders path. Do not build a general proxy.

GET /api/orders returns {mode, siteKey, areas, products:[{sku,name,fils,eligible}]}. Match products by exact SKU including trailing slashes. Prices are integer fils, so 1100 means AED 11.00. Use the gateway’s prices and eligibility. Keep unmatched and ineligible items out of checkout. Show them as enquiries through the pharmacy’s own product page. Never infer availability. Display the exact supported areas as delivery options, and “Collect at the pharmacy” as pickup. Payment is cash on delivery or cash at collection.

Review the basket, quantities, area, VAT-inclusive estimate and consent before submitting. Use crypto.randomUUID() for one checkout attempt and reuse the ID on unchanged retries. Send application/json to POST /api/orders. Example demo payload:
{
 "mode":"demo",
 "id":"b30cbd27-3e58-47ec-963e-d9c389e04db3",
 "area":"Al Bahia",
 "items":[{"sku":"mother-baby/chubs-baby-sensiti-wipes-40-pack/","qty":2}],
 "total":2200,
 "consent":true
}
Use 1–20 different SKUs, 1–20 units each. Do not send extra fields, client prices by line, notes, medical information, addresses or a destination number.

Only enable live checkout after explicit server-side activation AND the gateway returns mode live. Set mode to live and add name (first name), phone (UAE mobile), and challenge (fresh Cloudflare Turnstile token using the returned siteKey and action order). Require an unchecked consent box explaining that JS Ventures will forward the first name, mobile, area and basket to Al Alia Care Pharmacy via WhatsApp. The pharmacy arranges the exact address directly. Keep demo and live modes separate.

Only treat HTTP 202 with a matching mode and a reference as queued. Display the reference and “Request received. The pharmacy will contact you to confirm stock, final price and timing.” In demo, clearly say that no real order was sent. Do not claim WhatsApp delivery or pharmacy acceptance. Preserve the basket on errors, prevent double submission, refresh prices on 409, and support safe retries without changing the ID after a timeout. Test delivery, pickup, unavailable items, price changes, expired verification and offline errors. Do not send real orders during development.
