import { makeWASocket, useSqliteAuthState, DisconnectReason } from "baileys";
import QRCode from "qrcode";
import pino from "pino";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
export async function connect(env) {
  process.umask(0o077);
  const folder = join(homedir(), ".jsv-alalia");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const auth = await useSqliteAuthState({
    dbPath: join(folder, "session.sqlite"),
  });
  const logger = pino({ level: "silent" });
  let sock,
    delay = 1000;
  function start() {
    const s = makeWASocket({
      auth: auth.state,
      logger,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
    });
    s.ev.on("creds.update", () =>
      auth.saveCreds().catch(() => process.exit(1)),
    );
    s.ev.on("connection.update", async ({ connection, qr, lastDisconnect }) => {
      if (qr)
        console.log(
          await QRCode.toString(qr, { type: "terminal", small: true }),
        );
      if (connection === "open") {
        if (s.user?.id?.split(":")[0].split("@")[0] !== env.JSV_FROM) {
          console.error("Sender mismatch. Unlink this device.");
          process.exit(1);
        }
        sock = s;
        delay = 1000;
        console.log("Sender connected");
      }
      if (connection === "close") {
        sock = null;
        const code = lastDisconnect?.error?.output?.statusCode;
        if (
          [
            DisconnectReason.loggedOut,
            DisconnectReason.connectionReplaced,
            DisconnectReason.forbidden,
            DisconnectReason.badSession,
          ].includes(code) &&
          code
        ) {
          console.error("Session stopped. Check linked devices.");
          process.exit(1);
        }
        setTimeout(start, delay);
        delay = Math.min(delay * 2, 60000);
      }
    });
  }
  start();
  const send = async (text) => {
    if (!sock) throw Error("Disconnected");
    let timer;
    try {
      const msg = await Promise.race([
        sock.sendMessage(env.PHARMACY_TO + "@s.whatsapp.net", { text }),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error("Timeout")), 45000);
        }),
      ]);
      if (!msg?.key?.id) throw Error("Missing message ID");
    } finally {
      clearTimeout(timer);
    }
  };
  send.ready = () => !!sock;
  return send;
}
