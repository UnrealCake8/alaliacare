export function format({ ref, order: o }) {
  const money = (n) => "AED " + (n / 100).toFixed(2);
  return [
    "JS Ventures • Al Alia Care",
    "#" + ref,
    "New request — please confirm",
    o.name + " · " + o.phone,
    o.pickup
      ? "Collection · cash at pickup"
      : o.area + ", Ajman · cash on delivery",
    "",
    ...o.lines.map((l) => l.qty + " × " + l.name + " — " + money(l.amount)),
    "",
    "Estimated total incl. VAT: " + money(o.total),
    "Please contact the customer to confirm stock, final price and timing." +
      (!o.pickup ? " Arrange the exact address directly." : ""),
  ].join("\n");
}
export async function processOne(call, send) {
  const { job, review } = await call("claim");
  if (!job) return { review };
  const { ref, lease } = job,
    receipt = { ref, lease };
  const text = format(job);
  await call("begin", receipt);
  try {
    await send(text);
  } catch {
    await call("review", receipt);
    return { ref, state: "review" };
  }
  await call("ack", receipt);
  return { ref, state: "submitted" };
}
