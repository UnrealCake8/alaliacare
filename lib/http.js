export function handler(run) {
  return async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    const send = (status, data) => {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    };
    try {
      if (req.method === "GET") return send(200, await run("config"));
      if (
        req.method !== "POST" ||
        req.headers["content-type"]?.split(";")[0] !== "application/json"
      )
        return send(415, { error: "JSON required" });
      let b = req.body;
      if (!b) {
        let raw = "";
        req.setEncoding("utf8");
        for await (const part of req) {
          raw += part;
          if (raw.length > 16000) return send(413, { error: "Too large" });
        }
        try {
          b = JSON.parse(raw);
        } catch {
          return send(400, { error: "Invalid JSON" });
        }
      }
      if (!b || typeof b !== "object" || JSON.stringify(b).length > 16000)
        return send(400, { error: "Invalid request" });
      send(200, await run(b.op, b, req.headers.authorization));
    } catch (e) {
      const code = [400, 401, 403, 409].includes(e.status) ? e.status : 503;
      send(code, {
        error:
          code === 503
            ? "Ordering temporarily unavailable. Please retry later."
            : e.message,
      });
    }
  };
}
