import { createClient } from "@/lib/supabase/server";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return Response.json({ error: "auth" }, { status: 401 });
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return Response.json({ error: "auth" }, { status: 401 });

  const body = await request.text();
  if (body.length > 2_500_000) return Response.json({}, { status: 413 });

  const upstream = await fetch(`${supabaseUrl()}/functions/v1/celeste-stt`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: supabaseKey(),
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
