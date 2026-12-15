export default function health(req, res) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = req.method === "GET" ? 200 : 405;
  res.end(JSON.stringify({ service: "alaliacare-gateway", apiVersion: 1 }));
}
