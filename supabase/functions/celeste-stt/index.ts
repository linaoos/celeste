const env = (name: string) => Deno.env.get(name) ?? "";
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

function decodeBase64(b64: string) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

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
    if (!user.id) return reply({}, 401);
    const key = env("GROK_API_KEY");
    if (!key) return reply({ error: "not configured" }, 503);
    const raw = await req.text();
    if (raw.length > 2_500_000) return reply({}, 413);
    const body = JSON.parse(raw);
    const audio = typeof body.audio === "string" ? body.audio : "";
    const mime = typeof body.mime === "string" ? body.mime.slice(0, 80) : "audio/webm";
    if (audio.length < 32) return reply({}, 400);
    const language = body.language === "en" ? "en" : "ru";
    const bytes = decodeBase64(audio);
    const ext = mime.includes("wav") ? "wav" : mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : "webm";
    const form = new FormData();
    form.append("model", "grok-voice-transcribe-2.0");
    form.append("language", language);
    form.append("format", "true");
    form.append("file", new Blob([bytes], { type: mime }), "speech." + ext);
    const upstream = await fetch("https://api.grok.com/v1/stt", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    if (!upstream.ok) return reply({ error: "upstream", status: upstream.status }, 502);
    const data = await upstream.json();
    const text = typeof data?.text === "string" ? data.text.trim() : "";
    return text ? reply({ text }) : reply({ error: "empty" }, 502);
  } catch {
    return reply({ error: "request failed" }, 500);
  }
});
