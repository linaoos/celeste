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
  let stream = false;
  let handoff = false;
  let study = false;
  try {
    const parsed = JSON.parse(body);
    stream = parsed?.stream === true;
    handoff = parsed?.handoff === true;
    study = typeof parsed?.study === "string";
  } catch {
    return Response.json({}, { status: 400 });
  }

  const upstream = await fetch(
    `${supabaseUrl()}/functions/v1/${stream || handoff || study ? "celeste-web" : "celeste-chat"}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: supabaseKey(),
        "Content-Type": "application/json",
      },
      body,
    },
  );

  if (stream && upstream.body && upstream.headers.get("content-type")?.includes("text/event-stream")) {
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" },
    });
  }

  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
