import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

export async function POST(request: Request) {
  const body = await request.text();
  if (body.length > 2000) return Response.json({ error: "invalid" }, { status: 413 });

  const upstream = await fetch(`${supabaseUrl()}/functions/v1/celeste-signup`, {
    method: "POST",
    headers: {
      apikey: supabaseKey(),
      Authorization: `Bearer ${supabaseKey()}`,
      "Content-Type": "application/json",
    },
    body,
  });
  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
