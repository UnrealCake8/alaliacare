import { useSqliteAuthState, makeWASocket } from "baileys";
import "./whatsapp.js";
if (typeof makeWASocket !== "function")
  throw Error("Baileys socket unavailable");
const auth = await useSqliteAuthState({ dbPath: ":memory:" });
await auth.saveCreds();
auth.close();
console.log("Baileys and SQLite loaded. No connection made.");
