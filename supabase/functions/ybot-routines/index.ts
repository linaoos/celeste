import { collectSources, stripCitationMarkers } from "./sources.ts";

const env = (name: string) => Deno.env.get(name) ?? "";

type Json = Record<string, unknown>;

type RunRow = {
  id: string;
  routine_id: string;
  user_id: string;
  status: string;
  checkpoints: unknown;
  token_usage: unknown;
  tool_usage: unknown;
};

type RoutineRow = {
  id: string;
  user_id: string;
  bot_id: string;
  name: string;
  instruction: string;
  timezone: string;
  requires_approval_for_actions: boolean;
  chat_id: string | null;
};

type Limits = {
  max_steps: number;
  run_timeout_seconds: number;
};

type UsedSecret = { name: string; value: string };

function secretForms(value: string) {
  const forms = new Set<string>([value]);
  try {
    forms.add(encodeURIComponent(value));
  } catch {
    // Keep the raw value when it cannot be URL-encoded.
  }
  try {
    forms.add(btoa(value));
    forms.add(btoa(unescape(encodeURIComponent(value))));
  } catch {
    // Keep the raw value when it cannot be base64-encoded.
  }
  return [...forms].filter((item) => item.length >= 4).sort((a, b) => b.length - a.length);
}

function redactText(text: string, secrets: UsedSecret[]) {
  let next = text;
  for (const secret of secrets) {
    const hidden = "[скрыто: " + secret.name + "]";
    for (const form of secretForms(secret.value)) next = next.split(form).join(hidden);
  }
  return next;
}

function redactValue(value: unknown, secrets: UsedSecret[]): unknown {
  if (typeof value === "string") return redactText(value, secrets);
  if (Array.isArray(value)) return value.map((item) => redactValue(item, secrets));
  if (value && typeof value === "object") {
    const next: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (/^(authorization|cookie|x-api-key|api-key)$/i.test(key) && typeof item === "string") {
        const redacted = redactText(item, secrets);
        next[key] = redacted === item ? "[скрыто]" : redacted;
      } else next[key] = redactValue(item, secrets);
    }
    return next;
  }
  return value;
}

async function rememberSecret(userId: string, name: string, secrets: UsedSecret[]) {
  if (!name || secrets.some((item) => item.name === name)) return;
  const value = await rpc<string | null>("routine_read_user_secret", { owner: userId, secret_name: name });
  if (value) secrets.push({ name, value });
}

type Checkpoint = {
  kind: string;
  name?: string;
  input?: unknown;
  output?: string;
  call_id?: string;
  headers?: unknown;
  approved?: boolean;
  executed?: boolean;
  at?: string;
};

function stableArgs(value: unknown) {
  return JSON.stringify(value ?? {});
}

function toolHistory(checkpoints: Checkpoint[]) {
  return checkpoints
    .filter((item) => item.kind === "tool" && item.name && item.output)
    .map((item) => `${item.name} ${stableArgs(item.input)}: ${item.output}`)
    .join("\n\n");
}

function identicalCount(checkpoints: Checkpoint[], name: string, input: unknown) {
  const key = stableArgs(input);
  return checkpoints.filter((item) => item.kind === "tool" && item.name === name && stableArgs(item.input) === key).length;
}

function localizeRunError(message: string) {
  if (message === "step limit") return "Достигнут лимит шагов.";
  if (message === "empty result") return "Пустой ответ.";
  if (message === "routine missing") return "Рутина не найдена.";
  if (message === "rejected") return "Отклонено.";
  if (message === "daily limit") return "Лимит запусков на сегодня исчерпан.";
  if (message === "credits" || message.startsWith("model 403")) return "Закончились кредиты xAI, пополните баланс…";
  if (message.startsWith("model ")) return "Модель вернула ошибку.";
  if (message === "repeated tool call") return "Один и тот же вызов инструмента повторился больше двух раз.";
  return message;
}

const tools = [
  { type: "web_search" },
  {
    type: "function",
    name: "fetch_url",
    description: "Fetch a public http or https URL and return its visible text.",
    parameters: {
      type: "object",
      properties: { url: { type: "string" } },
      required: ["url"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "http_request",
    description: "Call an external HTTP API. Use secret_name for a saved user API key. GET is allowed. POST, PUT, PATCH, and DELETE may require approval.",
    parameters: {
      type: "object",
      properties: {
        method: { type: "string" },
        url: { type: "string" },
        secret_name: { type: "string" },
        body: { type: "string" },
      },
      required: ["method", "url"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "generate_image",
    description: "Generate one image when the routine asks for a picture.",
    parameters: {
      type: "object",
      properties: { prompt: { type: "string" } },
      required: ["prompt"],
      additionalProperties: false,
    },
  },
];

function secretKey() {
  const legacy = env("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const parsed: unknown = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
    if (!parsed || typeof parsed !== "object") return "";
    const record = parsed as Record<string, string>;
    return record.default || Object.values(record)[0] || "";
  } catch {
    return "";
  }
}

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function rest(path: string, init: RequestInit = {}) {
  const key = secretKey();
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + key);
  headers.set("apikey", key);
  if (!headers.has("Content-Type") && init.body) headers.set("Content-Type", "application/json");
  return fetch(env("SUPABASE_URL") + path, { ...init, headers });
}

async function rpc<T>(name: string, body: Json): Promise<T> {
  const response = await rest("/rest/v1/rpc/" + name, { method: "POST", body: JSON.stringify(body) });
  if (!response.ok) throw new Error(name + " failed");
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function select<T>(path: string): Promise<T> {
  const response = await rest("/rest/v1/" + path);
  if (!response.ok) throw new Error("select failed");
  return await response.json() as T;
}

async function patch(path: string, body: Json) {
  const response = await rest("/rest/v1/" + path, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("update failed");
}

async function insert<T>(table: string, body: Json): Promise<T> {
  const response = await rest("/rest/v1/" + table, {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("insert failed");
  const rows = await response.json() as T[];
  return rows[0];
}

function asCheckpoints(value: unknown): Checkpoint[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Checkpoint => !!item && typeof item === "object" && typeof (item as Checkpoint).kind === "string");
}

function parseArgs(raw: string) {
  try {
    const value: unknown = JSON.parse(raw || "{}");
    return value && typeof value === "object" ? value as Json : {};
  } catch {
    return {};
  }
}

function isPrivateHost(host: string) {
  const name = host.toLowerCase();
  if (name === "localhost" || name.endsWith(".localhost") || name.endsWith(".local")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(name)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(name)) return true;
  if (name === "::1" || name.startsWith("fc") || name.startsWith("fd") || name.startsWith("fe80")) return true;
  return false;
}

async function assertPublicUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("bad url");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("bad url");
  if (isPrivateHost(url.hostname)) throw new Error("blocked host");
  const records = await Deno.resolveDns(url.hostname, "A").catch(() => [] as string[]);
  if (records.some((ip) => isPrivateHost(ip))) throw new Error("blocked host");
  return url;
}

function htmlToText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 8000);
}

async function fetchUrlText(raw: string) {
  const url = await assertPublicUrl(raw);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: "follow" });
  const text = await response.text();
  const type = response.headers.get("content-type") || "";
  return (type.includes("html") ? htmlToText(text) : text.slice(0, 8000)) || "(empty)";
}

async function callHttp(userId: string, args: Json, secrets: UsedSecret[]) {
  const method = typeof args.method === "string" ? args.method.toUpperCase() : "GET";
  const url = typeof args.url === "string" ? args.url : "";
  await assertPublicUrl(url);
  const headers: Record<string, string> = { Accept: "application/json, text/plain, */*" };
  if (typeof args.secret_name === "string" && args.secret_name) {
    await rememberSecret(userId, args.secret_name, secrets);
    const secret = secrets.find((item) => item.name === args.secret_name)?.value;
    if (!secret) throw new Error("secret missing");
    headers.Authorization = "Bearer " + secret;
  }
  const body = typeof args.body === "string" ? args.body : undefined;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {
    method,
    headers,
    body: method === "GET" || method === "HEAD" ? undefined : body,
    signal: AbortSignal.timeout(20000),
  });
  const text = await response.text();
  return {
    output: redactText(`${response.status} ${text.slice(0, 4000)}`, secrets),
    headers: redactValue(headers, secrets) as Record<string, string>,
  };
}

function decodeBase64(b64: string) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function draw(promptText: string, key: string) {
  const response = await fetch("https://api.grok.com/v1/images/generations", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({
      model: "grok-imagine-image-2.0",
      prompt: promptText.slice(0, 800),
      n: 1,
      response_format: "b64_json",
    }),
    signal: AbortSignal.timeout(55000),
  });
  if (!response.ok) return null;
  const data = await response.json();
  const b64 = typeof data?.data?.[0]?.b64_json === "string" ? data.data[0].b64_json : "";
  const mime = typeof data?.data?.[0]?.mime_type === "string" ? data.data[0].mime_type : "image/jpeg";
  if (!b64 || b64.length > 6_000_000) return null;
  return { b64, mime };
}

async function storeImage(userId: string, b64: string, mime: string) {
  const service = secretKey();
  const base = env("SUPABASE_URL");
  const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const uploaded = await fetch(`${base}/storage/v1/object/ybot-files/${path}`, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + service,
      apikey: service,
      "Content-Type": mime,
      "x-upsert": "false",
    },
    body: decodeBase64(b64),
  });
  if (!uploaded.ok) return null;
  const signed = await fetch(`${base}/storage/v1/object/sign/ybot-files/${path}`, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + service,
      apikey: service,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ expiresIn: 60 * 60 * 24 * 7 }),
  });
  if (!signed.ok) return { path, url: "" };
  const payload = await signed.json();
  const relative = typeof payload?.signedURL === "string" ? payload.signedURL : "";
  const url = relative.startsWith("http") ? relative : relative ? `${base}/storage/v1${relative}` : "";
  return { path, url };
}

async function ensureChat(routine: RoutineRow) {
  if (routine.chat_id) return routine.chat_id;
  const chat = await insert<{ id: string }>("web_chats", {
    user_id: routine.user_id,
    bot_id: routine.bot_id,
    title: routine.name,
    pinned: true,
  });
  await patch("routines?id=eq." + routine.id, { chat_id: chat.id });
  return chat.id;
}

async function postMessage(userId: string, chatId: string, role: string, kind: string, content: string, payload: Json) {
  const row = await insert<{ id: string }>("web_messages", {
    user_id: userId,
    chat_id: chatId,
    role,
    kind,
    content,
    payload,
  });
  const chats = await select<Array<{ unread_count: number }>>("web_chats?id=eq." + chatId + "&select=unread_count");
  const unread = (chats[0]?.unread_count ?? 0) + 1;
  await patch("web_chats?id=eq." + chatId, { unread_count: unread, updated_at: new Date().toISOString() });
  if (payload.routine_id) await deliverTelegram(userId, content);
  return row.id;
}

async function deliverTelegram(userId: string, content: string) {
  const rows = await select<Array<{ id: string; external_chat_id: string | null; deliver_routines: boolean; status: string }>>(
    "connections?user_id=eq." + userId + "&provider=eq.telegram&select=id,external_chat_id,deliver_routines,status",
  );
  const connection = rows[0];
  if (!connection || connection.status !== "connected" || !connection.deliver_routines || !connection.external_chat_id) return;
  const token = await rpc<string | null>("read_connection_token", { p_connection: connection.id });
  if (!token) return;
  await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: connection.external_chat_id, text: content.slice(0, 3500) }),
  });
}

function needsApproval(method: string, required: boolean) {
  return required && !["GET", "HEAD"].includes(method.toUpperCase());
}

async function runOne(runId: string, limits: Limits, grok: string) {
  const runs = await select<RunRow[]>("routine_runs?id=eq." + runId + "&select=*");
  const run = runs[0];
  if (!run || run.status === "succeeded" || run.status === "failed" || run.status === "skipped_limit" || run.status === "waiting_approval") {
    return run?.status ?? "missing";
  }
  const claimed = await rpc<RunRow | null>("claim_routine_run", {
    target: runId,
    lease_seconds: limits.run_timeout_seconds,
  });
  if (!claimed?.id) return "busy";

  const routines = await select<RoutineRow[]>("routines?id=eq." + claimed.routine_id + "&select=*");
  const routine = routines[0];
  if (!routine) throw new Error("routine missing");
  const chatId = await ensureChat(routine);
  const checkpoints = asCheckpoints(claimed.checkpoints);
  const secrets: UsedSecret[] = [];
  for (const item of checkpoints) {
    const input = item.input && typeof item.input === "object" ? item.input as Json : null;
    if (typeof input?.secret_name === "string") await rememberSecret(routine.user_id, input.secret_name, secrets);
  }
  for (let index = 0; index < checkpoints.length; index++) {
    checkpoints[index] = redactValue(checkpoints[index], secrets) as Checkpoint;
  }
  const started = Date.now();
  const budget = Math.max(20, limits.run_timeout_seconds - 15) * 1000;
  let steps = checkpoints.filter((item) => item.kind === "tool" || item.kind === "model").length;
  const tokenUsage = claimed.token_usage && typeof claimed.token_usage === "object" ? { ...(claimed.token_usage as Json) } : {};
  const toolUsage = claimed.tool_usage && typeof claimed.tool_usage === "object" ? { ...(claimed.tool_usage as Json) } : {};

  const approved = checkpoints.some((item) => item.kind === "approval" && item.approved);
  const pending = [...checkpoints].reverse().find((item) => item.kind === "pending_http");

  if (pending && approved && pending.input && typeof pending.input === "object" && pending.executed !== true) {
    const already = checkpoints.some((item) => item.kind === "tool" && item.name === "http_request" && stableArgs(item.input) === stableArgs(pending.input));
    if (!already) {
      const called = await callHttp(routine.user_id, pending.input as Json, secrets);
      checkpoints.push({
        kind: "tool",
        name: "http_request",
        input: pending.input,
        output: called.output,
        headers: called.headers,
        call_id: pending.call_id,
        at: new Date().toISOString(),
      } as Checkpoint);
    }
    pending.executed = true;
      await patch("routine_runs?id=eq." + runId, { checkpoints: redactValue(checkpoints, secrets) });
  }

  while (steps < limits.max_steps) {
    if (Date.now() - started > budget) {
      await patch("routine_runs?id=eq." + runId, { status: "queued", checkpoints: redactValue(checkpoints, secrets), lease_until: null });
      await rpc("routine_queue_send", { payload: { run_id: runId, routine_id: routine.id } });
      return "checkpoint";
    }
    const history = redactText(toolHistory(checkpoints), secrets);
    const response = await fetch("https://api.grok.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + grok },
      body: JSON.stringify({
        model: env("CELESTE_MODEL") || "grok-4.3",
        store: false,
        instructions:
          "Ты выполняешь сохранённую задачу Ybot по расписанию. Отвечай по-русски, кратко и по делу. " +
          "Для свежих фактов используй веб-поиск. Не выдумывай источники. " +
          "Если результат инструмента уже есть ниже, не вызывай тот же инструмент с теми же аргументами снова. Сразу напиши итоговый ответ. " +
          "Если инструкция называет сохранённый ключ, передай его имя в secret_name. Никогда не печатай значение ключа или заголовок Authorization. " +
          "Не добавляй список источников в конце ответа. " +
          "Часовой пояс задачи: " + routine.timezone + ".",
        input: "Задача: " + routine.name + "\nИнструкция: " + routine.instruction + (history ? "\n\nУже сделано:\n" + history : ""),
        tools,
        tool_choice: "auto",
        include: ["web_search_call.action.sources"],
        max_output_tokens: 1200,
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      if (response.status === 403 || /credit|spending limit|permission-denied/i.test(detail)) throw new Error("credits");
      throw new Error("model " + response.status);
    }
    const payload = await response.json() as {
      output?: Array<{ type?: string; name?: string; arguments?: string; call_id?: string; content?: Array<{ type?: string; text?: string }> }>;
      output_text?: string;
      usage?: Json;
    };
    if (payload.usage) {
      tokenUsage.input_tokens = Number(tokenUsage.input_tokens || 0) + Number(payload.usage.input_tokens || 0);
      tokenUsage.output_tokens = Number(tokenUsage.output_tokens || 0) + Number(payload.usage.output_tokens || 0);
    }
    const calls = (payload.output ?? []).filter((item) => item.type === "function_call" && item.name);
    if (calls.length === 0) {
      const raw = (payload.output_text || (payload.output ?? []).flatMap((item) => item.content ?? []).map((part) => part.text || "").join("\n")).trim();
      let text = redactText(stripCitationMarkers(raw) || raw, secrets);
      if (secrets.length === 1) {
        text = text.replace(/\[скрыто\](?!:)/g, "[скрыто: " + secrets[0].name + "]");
      }
      if (!text) throw new Error("empty result");
      const sources = collectSources(payload, raw);
      const messageId = await postMessage(routine.user_id, chatId, "assistant", "text", text, {
        routine_id: routine.id,
        routine_run_id: runId,
        sources,
      });
      checkpoints.push({ kind: "model", output: text, at: new Date().toISOString() });
      await patch("routine_runs?id=eq." + runId, {
        status: "succeeded",
        finished_at: new Date().toISOString(),
        output_message_id: messageId,
        checkpoints: redactValue(checkpoints, secrets),
        token_usage: tokenUsage,
        tool_usage: toolUsage,
        lease_until: null,
        error: null,
      });
      await patch("routines?id=eq." + routine.id, { last_run_at: new Date().toISOString() });
      return "succeeded";
    }

    for (const call of calls) {
      steps += 1;
      const name = call.name || "";
      const args = parseArgs(call.arguments || "{}");
      const callId = typeof call.call_id === "string" ? call.call_id : "";
      const prior = callId
        ? checkpoints.find((item) => item.kind === "tool" && item.call_id === callId && item.output)
        : undefined;
      if (prior?.output) continue;
      if (identicalCount(checkpoints, name, args) >= 2) throw new Error("repeated tool call");
      const reused = [...checkpoints].reverse().find((item) => item.kind === "tool" && item.name === name && stableArgs(item.input) === stableArgs(args) && item.output);
      if (reused?.output) {
        checkpoints.push({ kind: "tool", name, input: args, output: reused.output, call_id: callId, at: new Date().toISOString() });
        await patch("routine_runs?id=eq." + runId, { checkpoints: redactValue(checkpoints, secrets), token_usage: tokenUsage, tool_usage: toolUsage });
        continue;
      }
      toolUsage[name] = Number(toolUsage[name] || 0) + 1;
      if (name === "http_request") {
        const method = typeof args.method === "string" ? args.method : "GET";
        if (needsApproval(method, routine.requires_approval_for_actions)) {
          checkpoints.push({ kind: "pending_http", name, input: args, call_id: callId, at: new Date().toISOString() });
          await postMessage(
            routine.user_id,
            chatId,
            "assistant",
            "approval",
            "Нужно подтверждение: " + method.toUpperCase() + " " + String(args.url || ""),
            { routine_run_id: runId, approval: true, method, url: args.url ?? "" },
          );
          await patch("routine_runs?id=eq." + runId, {
            status: "waiting_approval",
            checkpoints: redactValue(checkpoints, secrets),
            token_usage: tokenUsage,
            tool_usage: toolUsage,
            lease_until: null,
          });
          return "waiting_approval";
        }
      }
      let output = "";
      if (name === "fetch_url") output = redactText(await fetchUrlText(String(args.url || "")), secrets);
      else if (name === "http_request") {
        const called = await callHttp(routine.user_id, args, secrets);
        output = called.output;
        checkpoints.push({ kind: "tool", name, input: args, output, headers: called.headers, call_id: callId, at: new Date().toISOString() });
        const openApproval = [...checkpoints].reverse().find((item) => item.kind === "approval" && item.approved && item.executed !== true);
        if (openApproval) openApproval.executed = true;
        if (pending) pending.executed = true;
        await patch("routine_runs?id=eq." + runId, { checkpoints: redactValue(checkpoints, secrets), token_usage: tokenUsage, tool_usage: toolUsage });
        continue;
      }
      else if (name === "generate_image") {
        const drawn = await draw(String(args.prompt || ""), grok);
        if (!drawn) output = "image failed";
        else {
          const stored = await storeImage(routine.user_id, drawn.b64, drawn.mime);
          output = stored?.url || "image stored";
        }
      } else output = "unknown tool";
      checkpoints.push({ kind: "tool", name, input: args, output, call_id: callId, at: new Date().toISOString() });
      const openApproval = [...checkpoints].reverse().find((item) => item.kind === "approval" && item.approved && item.executed !== true);
      if (openApproval) openApproval.executed = true;
      if (pending) pending.executed = true;
      await patch("routine_runs?id=eq." + runId, { checkpoints: redactValue(checkpoints, secrets), token_usage: tokenUsage, tool_usage: toolUsage });
    }
  }
  throw new Error(localizeRunError("step limit"));
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return reply({}, 405);
    const token = req.headers.get("x-routine-secret") || "";
    const allowed = await rpc<boolean>("routine_secret_ok", { token });
    if (!allowed) return reply({}, 401);
    const grok = env("GROK_API_KEY");
    if (!grok) return reply({ error: "not configured" }, 503);
    const limitsRows = await select<Limits[]>("routine_limits?id=eq.1&select=max_steps,run_timeout_seconds");
    const limits = limitsRows[0] ?? { max_steps: 12, run_timeout_seconds: 120 };
    const jobs = await rpc<Array<{ msg_id: number; message: { run_id?: string } }>>("routine_queue_read", {
      vt: limits.run_timeout_seconds + 30,
      qty: 1,
    });
    const job = jobs?.[0];
    if (!job?.message?.run_id) return reply({ processed: 0 });
    try {
      const status = await runOne(job.message.run_id, limits, grok);
      await rpc("routine_queue_delete", { message_id: job.msg_id });
      return reply({ processed: 1, status });
    } catch (error) {
      const message = localizeRunError(error instanceof Error ? error.message : "failed");
      const failedRuns = await select<Array<{ user_id: string; routine_id: string }>>("routine_runs?id=eq." + job.message.run_id + "&select=user_id,routine_id");
      const failedRun = failedRuns[0];
      if (failedRun) {
        const failedRoutines = await select<RoutineRow[]>("routines?id=eq." + failedRun.routine_id + "&select=*");
        const failedRoutine = failedRoutines[0];
        if (failedRoutine) {
          const chatId = await ensureChat(failedRoutine);
          await postMessage(failedRun.user_id, chatId, "assistant", "text", message, {
            routine_id: failedRoutine.id,
            routine_run_id: job.message.run_id,
          });
        }
      }
      await patch("routine_runs?id=eq." + job.message.run_id, {
        status: "failed",
        finished_at: new Date().toISOString(),
        error: message.slice(0, 500),
        lease_until: null,
      });
      await rpc("routine_queue_delete", { message_id: job.msg_id });
      return reply({ processed: 1, status: "failed" });
    }
  } catch {
    return reply({ error: "request failed" }, 500);
  }
});
