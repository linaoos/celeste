import { serve } from "../functions/_shared/api.ts";

// Exercise the actual handler without listening on a port or using credentials.
Deno.test("owner gate, token and tool response", async () => {
  let handler!: (req: Request) => Promise<Response>;
  const original = Deno.serve;
  const network = globalThis.fetch;
  const values = new Map<string, string>([
    ["SUPABASE_URL", "https://auth.invalid"],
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
      return Response.json({
        output: [{
          type: "function_call",
          name: "get_screen",
          arguments: "{}",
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
    const ticket = await (await post({})).json();
    check(ticket.tools.length === 11 && ticket.value === "fixture");
    serve(false);
    check((await (await post({ input: "test" })).json()).name === "get_screen");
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
