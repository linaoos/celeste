import { serve } from "../functions/_shared/api.ts";

// Exercise the actual handler without listening on a port or using credentials.
Deno.test("owner gate, token and tool response", async () => {
  let handler!: (req: Request) => Promise<Response>;
  const original = Deno.serve;
  const network = globalThis.fetch;
  const values = new Map<string, string>([
    ["SUPABASE_URL", "https://auth.invalid"],
    ["SUPABASE_ANON_KEY", "anon"],
    ["CELESTE_OWNER_ID", "fixture"],
    ["GROK_API_KEY", "test-only"],
  ]);
  const env = Deno.env.get;
  let identity = "other";
  let upstream = 0;
  const check = (ok: boolean) => {
    if (!ok) throw Error("unexpected response");
  };
  try {
    Deno.env.get = (name) => values.get(name);
    Object.assign(Deno, {
      serve: (fn: typeof handler) => {
        handler = fn;
      },
    });
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith("/auth/v1/user")) {
        return Response.json({ id: identity });
      }
      if (String(url).includes("/rest/v1/settings")) {
        return Response.json([{ premium: false, phone_colleague: "a" }]);
      }
      upstream++;
      const payload = JSON.parse(String(init?.body));
      if (String(url).endsWith("/client_secrets")) {
        check(payload.expires_after.seconds === 60);
        return Response.json({ value: "fixture" });
      }
      if (payload.tools[0].type === "web_search") {
        return Response.json({
          output: [{ content: [{ text: "test result" }] }],
        });
      }
      const names = payload.tools.map((t: { name: string }) => t.name);
      check(!names.includes("open_app"));
      check(names.includes("show_visual"));
      return Response.json({
        output: [{
          type: "function_call",
          name: "speak",
          arguments: "{\"text\":\"ok\"}",
        }],
      });
    };
    const post = (body: object) =>
      handler(
        new Request("https://edge.invalid", {
          method: "POST",
          headers: { Authorization: "Bearer fixture" },
          body: JSON.stringify(body),
        }),
      );
    serve(true);
    check(
      (await handler(new Request("https://edge.invalid", { method: "POST" })))
        .status === 401,
    );
    check((await post({})).status === 403);
    check(upstream === 0);
    identity = "fixture";
    const ticket = await (await post({ core: true, screen: true, colleague_id: "a" })).json();
    check(ticket.value === "fixture");
    check(!ticket.tools.some((t: { name: string }) => t.name === "open_app"));
    serve(false);
    check((await (await post({ core: true, input: "test", screen: true, colleague_id: "a" })).json()).name === "speak");
    check(
      (await (await post({ search: "test" })).json()).args.text ===
        "test result",
    );
    check(upstream === 3);
  } finally {
    Deno.env.get = env;
    Deno.serve = original;
    globalThis.fetch = network;
  }
});
