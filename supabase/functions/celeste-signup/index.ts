import { z } from "npm:zod@3.25.76";

const env = (name: string) => Deno.env.get(name) ?? "";
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

const signupRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(72),
});

const secretKeysSchema = z.record(z.string());

const createdUserSchema = z.object({
  id: z.string().min(1),
});

const adminErrorSchema = z.object({
  msg: z.string().optional(),
  message: z.string().optional(),
  error_description: z.string().optional(),
});

function secretKey() {
  const legacy = env("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const parsed: unknown = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
    const keys = secretKeysSchema.safeParse(parsed);
    if (!keys.success) return "";
    return keys.data.default || Object.values(keys.data)[0] || "";
  } catch {
    return "";
  }
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return reply({}, 405);
    const raw = await req.text();
    if (raw.length > 2000) return reply({ kind: "invalid" }, 413);
    const json: unknown = JSON.parse(raw);
    const parsed = signupRequestSchema.safeParse(json);
    if (!parsed.success) return reply({ kind: "invalid" }, 400);

    const service = secretKey();
    const url = env("SUPABASE_URL");
    if (!service || !url) return reply({ kind: "failed" }, 503);

    const created = await fetch(url + "/auth/v1/admin/users", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + service,
        apikey: service,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: parsed.data.email,
        password: parsed.data.password,
        email_confirm: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const data: unknown = await created.json().catch(() => null);
    const user = createdUserSchema.safeParse(data);
    if (created.ok && user.success) return reply({ kind: "ok" });

    const adminError = adminErrorSchema.safeParse(data);
    const message = adminError.success
      ? [adminError.data.msg, adminError.data.message, adminError.data.error_description].filter(Boolean).join(" ")
      : "";
    if (created.status === 422 || /already|registered|exists/i.test(message)) {
      return reply({ kind: "exists" }, 409);
    }
    return reply({ kind: "failed" }, 502);
  } catch {
    return reply({ kind: "failed" }, 500);
  }
});
