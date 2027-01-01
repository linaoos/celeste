const env = (name: string) => Deno.env.get(name) ?? "";
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return reply({}, 405);
    const authorization = req.headers.get("Authorization") ?? "";
    if (!/^Bearer [^ ]+$/i.test(authorization)) return reply({}, 401);
    const auth = await fetch(env("SUPABASE_URL") + "/auth/v1/user", {
      headers: { authorization, apikey: env("SUPABASE_ANON_KEY") },
      signal: AbortSignal.timeout(5000),
    });
    if (!auth.ok) return reply({}, 401);
    const user = await auth.json();
    // Owner removed the CELESTE_OWNER_ID check on purpose for private testing.
    if (!user.id) return reply({}, 401);
    const key = env("GROK_API_KEY");
    if (!key) return reply({ error: "not configured" }, 503);
    const raw = await req.text();
    if (raw.length > 600000) return reply({}, 413);
    const b = JSON.parse(raw);
    const lang = b.language === "en" ? "English" : "Russian";
    const mate = typeof b.colleague === "string" ? b.colleague.slice(0, 24) : "Celeste";
    const role = typeof b.role === "string" ? b.role.slice(0, 40) : "";
    const input = typeof b.input === "string" ? b.input.slice(0, 12000) : "";
    if (!input) return reply({}, 400);
    const image = typeof b.image === "string" && b.image.length < 400000 ? b.image : "";
    const payloadInput = image
      ? [{
        role: "user",
        content: [
          { type: "input_text", text: input },
          { type: "input_image", image_url: "data:image/jpeg;base64," + image },
        ],
      }]
      : input;
    const upstream = await fetch("https://api.grok.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: JSON.stringify({
        model: env("CELESTE_MODEL") || "grok-4.3",
        store: false,
        stream: true,
        instructions:
          "Ты " + mate + ", агент в приложении Ybot. Роль: " + (role || "помощник") +
          ". Отвечай на языке: " + lang +
          ". Пиши обычным текстом или Markdown. Если нужен живой пример, добавь один блок ```html с полной страницей. Не вызывай инструменты телефона.",
        input: payloadInput,
        max_output_tokens: 1800,
      }),
    });
    if (!upstream.ok || !upstream.body) {
      return reply({ error: "upstream", status: upstream.status }, 502);
    }
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body!.getReader();
        let buffer = "";
        let text = "";
        const send = (data: unknown) =>
          controller.enqueue(encoder.encode("data: " + JSON.stringify(data) + "\n\n"));
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const parts = buffer.split("\n");
            buffer = parts.pop() ?? "";
            for (const line of parts) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload || payload === "[DONE]") continue;
              try {
                const event = JSON.parse(payload);
                const delta = event.delta ?? event.text ?? "";
                if (typeof delta === "string" && delta && (event.type === "response.output_text.delta" || event.type === "response.text.delta" || !event.type)) {
                  text += delta;
                  send({ delta });
                }
              } catch {
                // Ignore malformed upstream chunks.
              }
            }
          }
          send({ done: true, text });
        } catch {
          send({ error: "stream failed" });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return reply({ error: "request failed" }, 500);
  }
});
