const env = (name: string) => Deno.env.get(name) ?? "";
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

function secretKey() {
  const legacy = env("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const parsed: unknown = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
    if (!parsed || typeof parsed !== "object") return "";
    const record = parsed as Record<string, string>;
    return record.default || Object.values(record)[0] || "";
  } catch {
    return "";
  }
}

async function userId(req: Request) {
  const authorization = req.headers.get("Authorization") ?? "";
  if (!/^Bearer [^ ]+$/i.test(authorization)) return "";
  const auth = await fetch(env("SUPABASE_URL") + "/auth/v1/user", {
    headers: { authorization, apikey: env("SUPABASE_ANON_KEY") },
  });
  if (!auth.ok) return "";
  const user = await auth.json();
  return typeof user.id === "string" ? user.id : "";
}

async function service(path: string, init: RequestInit = {}) {
  const key = secretKey();
  return fetch(env("SUPABASE_URL") + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + key,
      apikey: key,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return reply({}, 405);
    const uid = await userId(req);
    if (!uid) return reply({}, 401);
    const body = await req.json();
    const provider = body.provider === "telegram" ? "telegram" : "";
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const botId = typeof body.bot_id === "string" ? body.bot_id.slice(0, 40) : "";
    const deliver = body.deliver_routines !== false;
    if (!provider || token.length < 20) return reply({ error: "invalid" }, 400);

    const authorization = req.headers.get("Authorization") ?? "";
    const saved = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/save_connection_token", {
      method: "POST",
      headers: {
        Authorization: authorization,
        apikey: env("SUPABASE_ANON_KEY"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_provider: provider, p_token: token, p_bot_id: botId, p_deliver: deliver }),
    });
    if (!saved.ok) return reply({ error: "save failed" }, 400);
    const connectionId = await saved.json();

    const me = await fetch("https://api.telegram.org/bot" + token + "/getMe");
    const profile = await me.json();
    if (!me.ok || profile?.ok !== true) {
      await service("/rest/v1/connections?id=eq." + connectionId, {
        method: "PATCH",
        body: JSON.stringify({ status: "error", last_error: "Telegram не принял токен.", updated_at: new Date().toISOString() }),
      });
      return reply({ status: "error", error: "Telegram не принял токен." }, 400);
    }

    const rows = await service("/rest/v1/connections?id=eq." + connectionId + "&select=webhook_secret");
    const list = await rows.json();
    const secret = typeof list?.[0]?.webhook_secret === "string" ? list[0].webhook_secret : "";
    const hook = env("SUPABASE_URL") + "/functions/v1/ybot-telegram?secret=" + secret;
    const hooked = await fetch("https://api.telegram.org/bot" + token + "/setWebhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: hook, allowed_updates: ["message"] }),
    });
    const hookBody = await hooked.json();
    const username = typeof profile?.result?.username === "string" ? profile.result.username : "";
    if (!hooked.ok || hookBody?.ok !== true) {
      await service("/rest/v1/connections?id=eq." + connectionId, {
        method: "PATCH",
        body: JSON.stringify({ status: "error", external_name: username, last_error: "Не получилось включить вебхук.", updated_at: new Date().toISOString() }),
      });
      return reply({ status: "error", error: "Не получилось включить вебхук." }, 502);
    }
    await service("/rest/v1/connections?id=eq." + connectionId, {
      method: "PATCH",
      body: JSON.stringify({
        status: "connected",
        external_name: username,
        bot_id: botId || null,
        deliver_routines: deliver,
        last_error: null,
        updated_at: new Date().toISOString(),
      }),
    });
    return reply({ status: "connected", username });
  } catch {
    return reply({ error: "request failed" }, 500);
  }
});
