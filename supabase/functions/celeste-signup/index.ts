const env = (name: string) => Deno.env.get(name) ?? "";
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

function secretKey() {
  const legacy = env("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}") as Record<string, string>;
    return keys.default || Object.values(keys)[0] || "";
  } catch {
    return "";
  }
}

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return reply({}, 405);
    const raw = await req.text();
    if (raw.length > 2000) return reply({}, 413);
    const body = JSON.parse(raw);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!validEmail(email) || password.length < 8 || password.length > 72) {
      return reply({ error: "invalid" }, 400);
    }
    const service = secretKey();
    const url = env("SUPABASE_URL");
    if (!service || !url) return reply({ error: "not configured" }, 503);

    const created = await fetch(url + "/auth/v1/admin/users", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + service,
        apikey: service,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await created.json().catch(() => ({}));
    if (created.ok && data?.id) return reply({ ok: true });

    const message = String(data?.msg || data?.message || data?.error_description || "");
    if (created.status === 422 || /already|registered|exists/i.test(message)) {
      return reply({ error: "exists" }, 409);
    }
    return reply({ error: "signup failed" }, 502);
  } catch {
    return reply({ error: "request failed" }, 500);
  }
});
