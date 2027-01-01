const env = (name: string) => Deno.env.get(name) ?? "";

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

async function telegram(token: string, method: string, body: Record<string, unknown>) {
  const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return response.json();
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return new Response("ok");
    const secret = new URL(req.url).searchParams.get("secret") || "";
    if (secret.length < 16) return new Response("no", { status: 401 });
    const found = await service("/rest/v1/connections?webhook_secret=eq." + secret + "&provider=eq.telegram&select=*");
    const rows = await found.json();
    const connection = rows?.[0];
    if (!connection?.id) return new Response("no", { status: 404 });
    const tokenResponse = await service("/rest/v1/rpc/read_connection_token", {
      method: "POST",
      body: JSON.stringify({ p_connection: connection.id }),
    });
    const token = await tokenResponse.json();
    if (typeof token !== "string" || !token) return new Response("no", { status: 500 });

    const update = await req.json();
    const message = update?.message;
    const chatId = message?.chat?.id;
    if (!chatId) return new Response("ok");
    await service("/rest/v1/connections?id=eq." + connection.id, {
      method: "PATCH",
      body: JSON.stringify({ external_chat_id: String(chatId), updated_at: new Date().toISOString() }),
    });

    const text = typeof message.text === "string" ? message.text : typeof message.caption === "string" ? message.caption : "";
    let image = "";
    const photo = Array.isArray(message.photo) ? message.photo[message.photo.length - 1] : null;
    if (photo?.file_id) {
      const file = await telegram(token, "getFile", { file_id: photo.file_id });
      const path = file?.result?.file_path;
      if (typeof path === "string") {
        const downloaded = await fetch("https://api.telegram.org/file/bot" + token + "/" + path);
        const bytes = new Uint8Array(await downloaded.arrayBuffer());
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        image = btoa(binary);
      }
    }
    if (!text && !image) {
      await telegram(token, "sendMessage", { chat_id: chatId, text: "Пришлите текст или изображение." });
      return new Response("ok");
    }

    const settingsResponse = await service("/rest/v1/settings?user_id=eq." + connection.user_id + "&select=colleagues,language");
    const settings = await settingsResponse.json();
    const colleagues = Array.isArray(settings?.[0]?.colleagues) ? settings[0].colleagues : [];
    const bot = colleagues.find((item: { id?: string }) => item.id === connection.bot_id) || colleagues[0] || {};
    const prompt = text || "Что на изображении?";
    const grok = env("GROK_API_KEY");
    const content = image
      ? [{ type: "input_text", text: prompt }, { type: "input_image", image_url: "data:image/jpeg;base64," + image }]
      : prompt;
    const model = await fetch("https://api.grok.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + grok },
      body: JSON.stringify({
        model: env("CELESTE_MODEL") || "grok-4.3",
        store: false,
        instructions: "Ты " + (bot.name || "Ybot") + ". " + (bot.instruction || bot.role || "Помощник") + " Отвечай по-русски, коротко и по делу.",
        input: image ? [{ role: "user", content }] : prompt,
        max_output_tokens: 800,
      }),
    });
    const detail = await model.text();
    let answer = "Не получилось получить ответ.";
    if (!model.ok && (model.status === 403 || /credit|spending limit|permission-denied/i.test(detail))) {
      answer = "Закончились кредиты xAI, пополните баланс…";
    } else {
      try {
        const payload = JSON.parse(detail);
        if (typeof payload?.output_text === "string" && payload.output_text.trim()) answer = payload.output_text.trim();
      } catch {
        // Keep the fallback reply when the model body is not JSON.
      }
    }
    await telegram(token, "sendMessage", { chat_id: chatId, text: answer.slice(0, 3500) });

    if (connection.bot_id) {
      const chats = await service("/rest/v1/web_chats?user_id=eq." + connection.user_id + "&bot_id=eq." + connection.bot_id + "&select=id&order=updated_at.desc&limit=1");
      const chatRows = await chats.json();
      let chat = chatRows?.[0]?.id as string | undefined;
      if (!chat) {
        const created = await service("/rest/v1/web_chats", {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ user_id: connection.user_id, bot_id: connection.bot_id, title: "Telegram", pinned: false }),
        });
        const createdRows = await created.json();
        chat = createdRows?.[0]?.id;
      }
      if (chat) {
        await service("/rest/v1/web_messages", {
          method: "POST",
          body: JSON.stringify([
            { user_id: connection.user_id, chat_id: chat, role: "user", kind: "text", content: prompt, payload: { channel: "telegram" } },
            { user_id: connection.user_id, chat_id: chat, role: "assistant", kind: "text", content: answer, payload: { channel: "telegram" } },
          ]),
        });
      }
    }
    return new Response("ok");
  } catch {
    return new Response("ok");
  }
});
