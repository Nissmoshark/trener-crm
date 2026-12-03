// Supabase Edge Function: API журналу тренувань, Telegram-вебхук і «будильник» (tick) — на Postgres.
import postgres from "npm:postgres@3.4.5";
import { Buffer } from "node:buffer";
import { createCore } from "../trainer/src/core.js";
import { pgStore } from "./store-pg.js";

if (!globalThis.Buffer) globalThis.Buffer = Buffer;
const env = (k) => (globalThis.Deno?.env.get(k) || "").trim();
const PUBLIC = env("PUBLIC_URL") || (env("SUPABASE_URL") ? env("SUPABASE_URL") + "/functions/v1/trainer" : "");
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });
const text = (t, status = 200) => new Response(t, { status, headers: { ...CORS, "content-type": "text/plain; charset=utf-8" } });

let core = null, ready = null;
function init() {
  if (!ready) ready = (async () => {
    const sql = postgres(env("SUPABASE_DB_URL"), { prepare: false, max: 3, idle_timeout: 20 });
    const st = pgStore(sql);
    await st.ensureSchema();
    // токен бота: секрет функції або той, що збережений у налаштуваннях (після перенесення даних)
    const botToken = env("TELEGRAM_BOT_TOKEN") || String((await st.get("kv", "bot_token"))?.value || "").trim();
    core = createCore(st, { log: (m) => console.error(m), publicUrl: PUBLIC, botToken, appUrl: env("APP_URL"), tickSlackMin: Number(env("TICK_SLACK_MIN") || 59) });
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

export async function handler(req) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    await init();
    await core.ensureBot();
    const url = new URL(req.url);
    const headers = Object.fromEntries(req.headers);
    if (url.searchParams.has("tick")) {
      const s = await core.settings();
      if (!s.secret || url.searchParams.get("tick") !== s.secret) return text("forbidden", 403);
      return json({ ok: true, done: await core.tick() });
    }
    if (url.searchParams.has("tg")) {
      const s = await core.settings();
      if (headers["x-telegram-bot-api-secret-token"] !== s.secret) return text("forbidden", 403);
      try { await core.onUpdate(JSON.parse((await req.text()) || "{}")); } catch (e) { await core.logError("bot", e); }
      return text("ok");
    }
    if (req.method !== "POST") return json({ ok: true, service: "trainer" });
    let body; try { body = JSON.parse((await req.text()) || "{}"); } catch { return json({ ok: false, error: "Невірний запит" }, 400); }
    const host = headers["x-forwarded-host"] || url.host;
    const ip = String(headers["x-forwarded-for"] || "").split(",")[0].trim() || "?";
    const base = PUBLIC || `https://${host}/functions/v1/trainer`;
    const [status, data] = await core.api(body, headers, { ip, baseUrl: base });
    return json(data, status);
  } catch (e) {
    console.error("fatal", e?.stack || e);
    return json({ ok: false, error: "Помилка сервера" }, 500);
  }
}
if (!globalThis.Deno?.env.get("TRAINER_TEST")) Deno.serve(handler);
