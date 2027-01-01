import { signupOutcome, signupRequestSchema } from "@/lib/signup";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

export async function POST(request: Request) {
  const raw: unknown = await request.json().catch(() => null);
  const parsed = signupRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ kind: "invalid" } satisfies { kind: "invalid" }, { status: 400 });
  }

  const upstream = await fetch(`${supabaseUrl()}/functions/v1/celeste-signup`, {
    method: "POST",
    headers: {
      apikey: supabaseKey(),
      Authorization: `Bearer ${supabaseKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(parsed.data),
  });
  const payload: unknown = await upstream.json().catch(() => null);
  const outcome = signupOutcome(payload);
  return Response.json(outcome, {
    status: signupStatus(outcome),
    headers: { "Cache-Control": "no-store" },
  });
}

function signupStatus(outcome: ReturnType<typeof signupOutcome>): number {
  switch (outcome.kind) {
    case "ok":
      return 200;
    case "exists":
      return 409;
    case "invalid":
      return 400;
    case "failed":
      return 502;
    default: {
      const exhaustive: never = outcome;
      return exhaustive;
    }
  }
}
