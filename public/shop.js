async function start() {
  const get = async (path) => {
    const r = await fetch(path);
    if (!r.ok) throw Error("offline");
    return r.json();
  };
  const [data, settings] = await Promise.all([
    get("/catalogue.json"),
    get("/api/orders"),
  ]);
  const live = settings.mode === "live";
  document.getElementById("notice").textContent = live
    ? "Orders forwarded by JS Ventures • Pay the pharmacy directly"
    : "JS Ventures demo • Sample orders only • No messages sent";
  if (live) {
    const js = document.createElement("script");
    js.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    document.head.append(js);
  }
  const $ = (id) => document.getElementById(id),
    shop = "https://alaliacare.ae/",
    money = (c) => (c / 100).toFixed(2),
    esc = (s) =>
      String(s)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;"),
    names = [
      "All",
      "Skin & hair",
      "Baby care",
      "Personal care",
      "Oral care",
      "Vitamins & wellness",
      "Sports nutrition",
      "Health devices",
      "First aid",
      "Supports & mobility",
    ],
    keys = [
      "",
      "skincare",
      "mother-baby",
      "personal-care-hygiene",
      "oral-care",
      "vitamins-minerals",
      "sports-nutrition",
      "health-devices",
      "first-aid",
      "supports-mobility",
    ];
  const cat = (name, url) =>
    keys.indexOf(url.split("/")[0]) > 0
      ? keys.indexOf(url.split("/")[0])
      : /La Roche|Dercos|LiftActiv|Normaderm/i.test(name)
        ? 1
        : /Vichy/i.test(name)
          ? 3
          : /Applied Nutrition|Creatine|ISO100|Levrone|MuscleTech|Nuclear Nutrition|Optimum Nutrition/i.test(
                name,
              )
            ? 6
            : 5;
  const all = data.map(([n, p, img, path, b], id) => ({
    n,
    c: Math.round(p * 100),
    photo: img.startsWith("https://")
      ? img
      : shop + "wp-content/uploads/2026/12/" + img,
    url: shop + "products/" + path,
    sku: path,
    b: b && (!settings.approved || settings.approved.includes(path)),
    id,
    group: cat(n, path),
  }));
  const areas = [
      "Al Alia",
      "Al Raqaib 1",
      "Al Raqaib 2",
      "Al Bahia",
      "Collect at the pharmacy",
    ],
    bag = new Map(),
    dlg = $("drawer"),
    panel = $("panel");
  let selected = 0,
    limit = 20,
    area = "",
    view = "",
    detailId = 0;
  function photo(p) {
    return (
      '<div class="photo"><img referrerpolicy="no-referrer" loading="lazy" src="' +
      esc(p.photo) +
      '" alt="' +
      esc(p.n) +
      '"></div>'
    );
  }
  document.addEventListener(
    "error",
    (e) => {
      if (e.target.tagName === "IMG")
        e.target.parentElement.innerHTML =
          '<div style="text-align:center;color:#006657;font-size:32px">✚<br><small>Photo unavailable</small></div>';
    },
    true,
  );
  function qty(p) {
    return (
      '<div class="qty"><button aria-label="Decrease ' +
      esc(p.n) +
      '" data-minus="' +
      p.id +
      '">−</button><b>' +
      bag.get(p.id) +
      '</b><button aria-label="Increase ' +
      esc(p.n) +
      '" data-plus="' +
      p.id +
      '">+</button></div>'
    );
  }
  function action(p) {
    return bag.has(p.id)
      ? qty(p)
      : '<button class="add" data-' +
          (p.b ? "plus" : "ask") +
          '="' +
          p.id +
          '">' +
          (p.b ? "+ Add to basket" : "View enquiry ↗") +
          "</button>";
  }
  const price = (c) => '<b class="price"><i>AED</i> ' + money(c) + "</b>";
  function filters() {
    $("cats").innerHTML = names
      .map(
        (n, i) =>
          '<button class="chip" aria-pressed="' +
          (i === selected) +
          '" data-cat="' +
          i +
          '">' +
          n +
          "</button>",
      )
      .join("");
  }
  function display() {
    const q = $("search").value.trim().toLowerCase().split(/\s+/);
    const list = all.filter(
      (p) =>
        (!selected || selected === p.group) &&
        q.every((s) => p.n.toLowerCase().includes(s)),
    );
    const order = $("sort").selectedIndex;
    if (order)
      list.sort((a, b) =>
        order === 1
          ? a.c - b.c
          : order === 2
            ? b.c - a.c
            : a.n.localeCompare(b.n),
      );
    $("title").textContent = selected ? names[selected] : "All products";
    $("results").textContent =
      list.length +
      " product" +
      (list.length === 1 ? "" : "s") +
      " · VAT included";
    $("grid").innerHTML =
      list
        .slice(0, limit)
        .map(
          (p) =>
            '<article class="card"><button data-detail="' +
            p.id +
            '">' +
            photo(p) +
            "<small>" +
            names[p.group] +
            "</small><strong>" +
            esc(p.n) +
            "</strong></button>" +
            price(p.c) +
            '<div data-controls="' +
            p.id +
            '">' +
            action(p) +
            "</div></article>",
        )
        .join("") ||
      '<div style="grid-column:1/-1" class="center"><h3>No matches here</h3><p>Try a shorter name or clear the category.</p><br><button class="pill" data-reset>Clear filters</button></div>';
    $("more").hidden = limit >= list.length;
    $("more").textContent =
      "Show " + Math.min(20, list.length - limit) + " more products";
    $("hero").hidden = !!q[0] || !!selected;
  }
  const total = () => [...bag].reduce((s, [id, num]) => s + all[id].c * num, 0);
  function show(title, content, mode) {
    view = mode;
    panel.innerHTML =
      '<div class="between"><h2 id="panelTitle">' +
      title +
      '</h2><button aria-label="Close" class="close" data-close>×</button></div>' +
      content;
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }
  function detail(id) {
    detailId = id;
    const p = all[id];
    show(
      "Product details",
      photo(p) +
        "<small>" +
        names[p.group] +
        "</small><h3>" +
        esc(p.n) +
        "</h3>" +
        price(p.c) +
        "<small>VAT included · Subject to stock confirmation</small>" +
        action(p) +
        (bag.has(id)
          ? '<button data-bag class="pill">Review basket</button>'
          : "") +
        '<a class="link" target="_blank" rel="noopener" href="' +
        esc(p.url) +
        '">Full details on the pharmacy site ↗</a>',
      "detail",
    );
  }
  function change(id, d) {
    if (!all[id]?.b) return;
    const num = (bag.get(id) || 0) + d;
    if (num > 0) bag.set(id, num);
    else bag.delete(id);
    $("count").textContent = [...bag.values()].reduce((a, b) => a + b, 0);
    const controls = document.querySelector('[data-controls="' + id + '"]');
    if (controls) controls.innerHTML = action(all[id]);
    if (dlg.open) {
      const y = dlg.scrollTop;
      if (view === "bag") basket();
      if (view === "detail") detail(id);
      dlg.scrollTop = y;
    }
  }
  function basket() {
    if (!bag.size)
      return show(
        "Your basket",
        '<p>Your basket is empty.</p><button class="pill" data-close>Browse products</button>',
        "bag",
      );
    const rows = [...bag]
      .map(([id, num]) => {
        const p = all[id];
        return (
          '<div class="item">' +
          photo(p) +
          "<div><strong>" +
          esc(p.n) +
          '</strong><div class="between"><small>' +
          num +
          " × AED " +
          money(p.c) +
          "</small><b>AED " +
          money(p.c * num) +
          "</b></div>" +
          qty(p) +
          '<button class="muted" style="margin-top:9px" data-remove="' +
          id +
          '">Remove</button></div></div>'
        );
      })
      .join("");
    show(
      "Your basket",
      rows +
        '<label>Delivery or collection<select id="area"><option value="">Choose an area or pickup</option>' +
        areas
          .map(
            (x, i) =>
              '<option value="' +
              x +
              '" ' +
              (area === x ? "selected" : "") +
              ">" +
              (i < 4 ? "Deliver to " : "") +
              x +
              "</option>",
          )
          .join("") +
        '</select></label><div class="hint" id="terms"></div><div class="between">Estimated total ' +
        price(total()) +
        '</div><small>VAT included. The pharmacy confirms final prices and availability. Arrange your exact address directly with the pharmacy.</small><button class="pill" id="review">Review request →</button><button class="link" data-close>Continue shopping</button>',
      "bag",
    );
    const update = () => {
      area = $("area").value;
      $("terms").textContent =
        area === areas[4]
          ? "Cash at pickup · Shop 09, Street 2743, Al Alia. Wait for the ready message."
          : "Cash on delivery · Free same-day delivery for eligible local orders.";
      $("review").disabled = !area;
      $("review").style.opacity = area ? 1 : 0.48;
    };
    $("area").onchange = update;
    update();
    $("review").onclick = () => review();
  }
  function enquiry(id) {
    const p = all[id];
    show(
      "Pharmacy enquiry",
      photo(p) +
        "<strong>" +
        esc(p.n) +
        '</strong><p>This product is outside our automated checkout. Ask the pharmacy directly about availability.</p><a class="pill" target="_blank" rel="noopener" href="' +
        esc(p.url) +
        '">Visit pharmacy product page ↗</a>',
      "ask",
    );
  }
  let pending, widget;
  function review() {
    if (widget != null) {
      window.turnstile?.remove(widget);
      widget = null;
    }
    const lines = [...bag]
      .map(
        ([id, n]) =>
          '<div class="between"><span>' +
          n +
          " × " +
          esc(all[id].n) +
          '</span><b style="white-space:nowrap">AED ' +
          money(all[id].c * n) +
          "</b></div>",
      )
      .join("");
    show(
      live ? "Review request" : "Try a demo order",
      lines +
        '<div class="hint">' +
        esc(area) +
        " · " +
        (area === areas[4] ? "Cash at pickup" : "Cash on delivery") +
        "<br>Estimated total including VAT · <strong>AED " +
        money(total()) +
        '</strong></div><form id="checkout">' +
        (live
          ? '<label>First name<input class="field" name="name" required maxlength="50" autocomplete="given-name"></label><label>UAE mobile number<input type="tel" class="field" name="phone" required maxlength="20" placeholder="05X XXX XXXX" autocomplete="tel"></label><small>The pharmacy will contact you for your exact address. Do not enter medical details. JS Ventures removes the queued contact details after forwarding. WhatsApp copies may remain with the parties.</small>'
          : "<p>Sample contact · Demo customer, +971 5X XXX XXXX. No personal information is needed.</p>") +
        '<label class="agree"><input type="checkbox" required name="consent">' +
        (live
          ? "I agree to JS Ventures forwarding my name, phone, area and basket via WhatsApp to Al Alia Care Pharmacy for this request."
          : "I understand this is a simulation. No order will reach the pharmacy.") +
        '</label><div id="check"></div><p role="alert" id="error"></p><button class="pill" id="submit">' +
        (live ? "Send order request" : "Queue demo request") +
        '</button></form><button data-bag class="link">Edit basket</button>',
      "review",
    );
    const form = $("checkout"),
      submit = $("submit"),
      err = $("error");
    if (live) {
      if (!window.turnstile) {
        submit.disabled = true;
        err.textContent =
          "Verification unavailable. Return to your basket and retry.";
      } else
        widget = window.turnstile.render("#check", {
          sitekey: settings.siteKey,
          action: "order",
        });
    }
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      const f = new FormData(form),
        body = {
          op: "order",
          area,
          total: total(),
          items: [...bag].map(([id, qty]) => ({ sku: all[id].sku, qty })),
          consent: f.has("consent"),
          ...(live ? { name: f.get("name"), phone: f.get("phone") } : {}),
        };
      const identity = JSON.stringify(body);
      if (pending?.identity !== identity)
        pending = { id: crypto.randomUUID(), identity };
      const id = pending.id;
      const prevent = (e) => e.preventDefault();
      dlg.addEventListener("cancel", prevent);
      const controls = panel.querySelectorAll("button,input");
      controls.forEach((el) => (el.disabled = true));
      err.textContent = "Submitting…";
      try {
        const response = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...body,
            id,
            challenge: f.get("cf-turnstile-response"),
          }),
          signal: AbortSignal.timeout(15000),
        });
        const result = await response.json();
        if (!response.ok) {
          err.textContent = result.error || "Please retry.";
          return;
        }
        if (!result.reference) throw Error("Missing receipt");
        pending = null;
        bag.clear();
        $("count").textContent = "0";
        display();
        show(
          live ? "Request queued" : "Demo queued",
          '<div class="hint"><b>Reference</b><p class="ref">' +
            esc(result.reference) +
            "</p></div><p>" +
            (live
              ? "Save this reference. The pharmacy has not confirmed your order yet. Wait for contact before travelling. If you hear nothing, check with the pharmacy before ordering again."
              : "The local relay can now process the simulated order. No payment or WhatsApp message will be sent.") +
            '</p><button class="pill" data-close>Back to shop</button>',
          "done",
        );
      } catch {
        err.textContent =
          "No confirmation received. Retry here without changing the request to avoid duplicates.";
      } finally {
        dlg.removeEventListener("cancel", prevent);
        controls.forEach((el) => (el.disabled = false));
        if (live && widget != null && form.isConnected)
          window.turnstile.reset(widget);
      }
    };
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const d = btn.dataset;
    if ("close" in d) dlg.close();
    if ("bag" in d) basket();
    if ("detail" in d) detail(+d.detail);
    if ("ask" in d) enquiry(+d.ask);
    if ("plus" in d) change(+d.plus, 1);
    if ("minus" in d) change(+d.minus, -1);
    if ("remove" in d) change(+d.remove, -bag.get(+d.remove));
    if ("cat" in d || "reset" in d) {
      selected = +(d.cat || 0);
      if ("reset" in d) $("search").value = "";
      limit = 20;
      filters();
      display();
      $("cats").children[selected].scrollIntoView({
        inline: "center",
        block: "nearest",
      });
      $("head").scrollIntoView({ block: "start" });
    }
  });
  $("search").oninput = () => {
    limit = 20;
    display();
    window.scrollTo(0, 0);
  };
  $("sort").onchange = () => {
    limit = 20;
    display();
  };
  $("more").onclick = () => {
    limit += 20;
    display();
  };
  $("open").onclick = basket;
  $("how").onclick = () =>
    show(
      "How to order",
      '<h3>1 · Choose your products</h3><p>Add packs to your basket. For WhatsApp-only items, contact the pharmacy directly.</p><h3>2 · Review and send</h3><p>Choose delivery or pickup. JS Ventures forwards your request to the pharmacy. Wait for confirmation before travelling.</p><h3>3 · Pay in cash</h3><p>Pay when the order arrives or when you collect at Shop 09, Street 2743, Al Alia.</p><a class="link" href="https://alaliacare.ae/product-category/pharmacist-enquiries/">Pharmacist enquiries ↗</a><button class="pill" data-close>Browse products</button>',
      "how",
    );
  filters();
  display();
}
start().catch(() => {
  document.getElementById("notice").textContent =
    "Shop unavailable. Please try again later.";
});
