import { collectSources, stripCitationMarkers } from "./sources.ts";

const env = (name: string) => Deno.env.get(name) ?? "";
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

const tools = [
  { type: "web_search" },
  {
    type: "function",
    name: "generate_image",
    description:
      "Generate one real image when the user asks to draw, paint, illustrate, or create a picture. Do not use this tool for HTML animations or code.",
    parameters: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Detailed image prompt in the user's language" },
      },
      required: ["prompt"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "ask_question",
    description:
      "Ask the user a multiple-choice question only when you still need a choice. If the latest user message already answers the previous question, do not call this tool. Use this instead of printing A) B) C) options as plain text. Always include a short Other choice.",
    parameters: {
      type: "object",
      properties: {
        question: { type: "string" },
        options: {
          type: "array",
          items: { type: "string" },
          minItems: 2,
          maxItems: 6,
        },
        multi: { type: "boolean" },
      },
      required: ["question", "options"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "create_routine",
    description:
      "Propose a scheduled routine when the user asks for a recurring task, digest, reminder, or automation. Do not claim it is already saved. Return a short name, the instruction to run later, a 5-field cron schedule, an IANA timezone, and a human schedule label in the user's language.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        instruction: { type: "string" },
        schedule: { type: "string", description: "Five-field cron, for example 0 8 * * 1-5" },
        timezone: { type: "string", description: "IANA timezone, for example Europe/Moscow" },
        schedule_label: { type: "string", description: "Human schedule in the user's language" },
      },
      required: ["name", "instruction", "schedule", "timezone"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "save_memory",
    description: "Save one durable fact about the user for this bot: a preference, name, constraint, or lasting detail. Do not save temporary chat.",
    parameters: {
      type: "object",
      properties: { content: { type: "string" } },
      required: ["content"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "update_memory",
    description: "Replace an existing memory when a saved fact changed. Use the memory id from the prompt.",
    parameters: {
      type: "object",
      properties: { id: { type: "string" }, content: { type: "string" } },
      required: ["id", "content"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "forget_memory",
    description: "Delete a saved memory when the user asks to forget it or the fact is no longer true.",
    parameters: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "schedule_routine",
    description:
      "Save a reminder or follow-up for this user. Use ONCE:YYYY-MM-DDTHH:MM in the user's timezone for a one-off reminder such as tomorrow at 9. Use a 5-field cron for repeats. Minimum interval is 15 minutes. At most 10 active routines and 30 runs a day.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        instruction: { type: "string" },
        schedule: { type: "string" },
        timezone: { type: "string" },
      },
      required: ["name", "instruction", "schedule", "timezone"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "send_to_bot",
    description: "Hand a task to another bot of this user. Use the bot name. Do not hand the task back to yourself.",
    parameters: {
      type: "object",
      properties: {
        bot: { type: "string" },
        task: { type: "string" },
      },
      required: ["bot", "task"],
      additionalProperties: false,
    },
  },
];

async function serviceRest(path: string, init: RequestInit = {}) {
  const key = secretKey();
  return fetch(env("SUPABASE_URL") + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + key,
      apikey: key,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init.headers ?? {}),
    },
  });
}

async function runHandoff(userId: string, fromBot: string, toName: string, task: string, originChat: string, depth: number) {
  const key = env("GROK_API_KEY");
  const recent = await serviceRest(`/rest/v1/bot_handoffs?user_id=eq.${userId}&created_at=gte.${new Date(Date.now() - 3600000).toISOString()}&select=id`);
  const recentRows = await recent.json();
  if (depth >= 2 || (Array.isArray(recentRows) && recentRows.length >= 10)) {
    return { status: "rejected", text: "Передача отклонена: слишком много передач или слишком глубокая цепочка." };
  }
  const settingsResponse = await serviceRest(`/rest/v1/settings?user_id=eq.${userId}&select=colleagues`);
  const settings = await settingsResponse.json();
  const colleagues = Array.isArray(settings?.[0]?.colleagues) ? settings[0].colleagues : [];
  const target = colleagues.find((item: { name?: string; id?: string }) => String(item.name || "").toLowerCase() === toName.trim().toLowerCase());
  if (!target?.id || target.id === fromBot) return { status: "rejected", text: "Такого бота нет." };
  const inserted = await serviceRest("/rest/v1/bot_handoffs", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, from_bot: fromBot, to_bot: target.id, origin_chat: originChat || null, task: task.slice(0, 4000), status: "running", depth }),
  });
  const handoff = (await inserted.json())?.[0];
  const chats = await serviceRest(`/rest/v1/web_chats?user_id=eq.${userId}&bot_id=eq.${target.id}&select=id&order=updated_at.desc&limit=1`);
  let chatId = (await chats.json())?.[0]?.id as string | undefined;
  if (!chatId) {
    const created = await serviceRest("/rest/v1/web_chats", {
      method: "POST",
      body: JSON.stringify({ user_id: userId, bot_id: target.id, title: target.name || "Бот", pinned: false }),
    });
    chatId = (await created.json())?.[0]?.id;
  }
  if (chatId) {
    await serviceRest("/rest/v1/web_messages", {
      method: "POST",
      body: JSON.stringify({ user_id: userId, chat_id: chatId, role: "user", kind: "text", content: task, payload: { handoff_id: handoff?.id ?? "" } }),
    });
  }
  let answer = "Не получилось выполнить задачу.";
  if (key) {
    const model = await fetch("https://api.grok.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({
        model: env("CELESTE_MODEL") || "grok-4.3",
        store: false,
        instructions: "Ты " + (target.name || "бот") + ". " + (target.instruction || target.role || "") + " Ответь по задаче коротко.",
        input: task,
        max_output_tokens: 800,
      }),
    });
    const detail = await model.text();
    if (!model.ok && (model.status === 403 || /credit|spending limit|permission-denied/i.test(detail))) {
      answer = "Закончились кредиты xAI, пополните баланс…";
    } else {
      try {
        const payload = JSON.parse(detail);
        if (model.ok && typeof payload?.output_text === "string" && payload.output_text.trim()) answer = payload.output_text.trim();
      } catch {
        // Keep the fallback answer when the model body is not JSON.
      }
    }
  }
  if (chatId) {
    await serviceRest("/rest/v1/web_messages", {
      method: "POST",
      body: JSON.stringify({ user_id: userId, chat_id: chatId, role: "assistant", kind: "text", content: answer, payload: { handoff_id: handoff?.id ?? "" } }),
    });
    await serviceRest(`/rest/v1/web_chats?id=eq.${chatId}`, {
      method: "PATCH",
      body: JSON.stringify({ unread_count: 1, updated_at: new Date().toISOString() }),
    });
  }
  if (originChat) {
    await serviceRest("/rest/v1/web_messages", {
      method: "POST",
      body: JSON.stringify({
        user_id: userId,
        chat_id: originChat,
        role: "assistant",
        kind: "handoff",
        content: answer,
        payload: { from: colleagues.find((item: { id?: string; name?: string }) => item.id === fromBot)?.name || fromBot, to: target.name || toName, task, status: "done" },
      }),
    });
    await serviceRest(`/rest/v1/web_chats?id=eq.${originChat}`, {
      method: "PATCH",
      body: JSON.stringify({ unread_count: 1, updated_at: new Date().toISOString() }),
    });
  }
  if (handoff?.id) {
    await serviceRest(`/rest/v1/bot_handoffs?id=eq.${handoff.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "done" }),
    });
  }
  return { status: "done", text: answer, to: target.name || toName };
}

type MemoryRow = { id: string; content: string };

async function loadMemories(userId: string, botId: string) {
  const service = secretKey();
  const base = env("SUPABASE_URL");
  if (!service || !base || !botId) return [] as MemoryRow[];
  const response = await fetch(
    `${base}/rest/v1/bot_memories?user_id=eq.${userId}&bot_id=eq.${encodeURIComponent(botId)}&select=id,content&order=updated_at.desc&limit=40`,
    { headers: { Authorization: "Bearer " + service, apikey: service } },
  );
  if (!response.ok) return [] as MemoryRow[];
  const rows = await response.json();
  return Array.isArray(rows)
    ? rows.filter((row: unknown): row is MemoryRow => !!row && typeof row === "object" && typeof (row as MemoryRow).id === "string" && typeof (row as MemoryRow).content === "string")
    : [];
}

function relevantMemories(rows: MemoryRow[], query: string) {
  const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3);
  const scored = rows.map((row) => {
    const text = row.content.toLowerCase();
    const score = words.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), 0);
    return { row, score };
  });
  const picked = scored.filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 12).map((item) => item.row);
  const rest = rows.filter((row) => !picked.some((item) => item.id === row.id)).slice(0, Math.max(0, 8 - picked.length));
  return [...picked, ...rest].slice(0, 16);
}

async function writeMemory(userId: string, botId: string, name: string, args: Record<string, unknown>) {
  const service = secretKey();
  const base = env("SUPABASE_URL");
  if (!service || !base || !botId) return "memory unavailable";
  const headers = {
    Authorization: "Bearer " + service,
    apikey: service,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  const content = typeof args.content === "string" ? args.content.trim().slice(0, 500) : "";
  const id = typeof args.id === "string" ? args.id : "";
  if (name === "save_memory") {
    if (content.length < 2) return "empty";
    const response = await fetch(`${base}/rest/v1/bot_memories`, {
      method: "POST",
      headers,
      body: JSON.stringify({ user_id: userId, bot_id: botId, content }),
    });
    return response.ok ? "saved" : "save failed";
  }
  if (!id) return "missing id";
  const filter = `${base}/rest/v1/bot_memories?id=eq.${encodeURIComponent(id)}&user_id=eq.${userId}&bot_id=eq.${encodeURIComponent(botId)}`;
  if (name === "update_memory") {
    if (content.length < 2) return "empty";
    const response = await fetch(filter, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ content, updated_at: new Date().toISOString() }),
    });
    return response.ok ? "updated" : "update failed";
  }
  const response = await fetch(filter, { method: "DELETE", headers });
  return response.ok ? "forgotten" : "forget failed";
}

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

function decodeBase64(b64: string) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function storeImage(userId: string, b64: string, mime: string) {
  const service = secretKey();
  const base = env("SUPABASE_URL");
  if (!service || !base) return null;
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

function parseArgs(raw: string) {
  try {
    const value: unknown = JSON.parse(raw || "{}");
    return value && typeof value === "object" ? value as Record<string, unknown> : {};
  } catch {
    return {};
  }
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
    const b = JSON.parse(raw);
    if (typeof b.study === "string") {
      const kind = b.study;
      const topic = typeof b.topic === "string" ? b.topic.slice(0, 200) : "";
      const level = typeof b.level === "string" ? b.level.slice(0, 40) : "";
      const deadline = typeof b.deadline === "string" ? b.deadline.slice(0, 20) : "";
      const minutes = typeof b.minutes === "number" ? b.minutes : 30;
      const lesson = typeof b.lesson === "string" ? b.lesson.slice(0, 200) : "";
      const zone = typeof b.timezone === "string" && b.timezone.length > 0 && b.timezone.length < 64 ? b.timezone : "UTC";
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      if (!topic) return reply({}, 400);
      const instructions = kind === "materials"
        ? "Найди 2-3 качественных источника по теме, проверь что страница относится к теме, и верни JSON {summary, sources:[{title,url}]}. Пиши по-русски."
        : kind === "practice"
          ? "Составь практику по уроку. Верни JSON {quiz:[{question, options, answer, explain}]}. answer — индекс верного варианта с нуля. Вопросы разной сложности, объяснение для ошибки. Пиши по-русски."
          : "Составь учебный план назад от дедлайна. Сначала диагностика и предпосылки, потом практика. Нагрузка дня не больше minutes. Верни JSON {diagnostic, modules:[{title, lessons:[{id, title, date, minutes, summary, sources, quiz}]}]}. date в формате YYYY-MM-DD. Пиши по-русски.";
      const model = await fetch("https://api.grok.com/v1/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify({
          model: env("CELESTE_MODEL") || "grok-4.3",
          store: false,
          instructions,
          input: `Тема: ${topic}. Уровень: ${level}. Дедлайн: ${deadline}. Минут в день: ${minutes}. Урок: ${lesson}. Часовой пояс: ${zone}. Сегодня: ${today}. Даты уроков ставь в этом поясе.`,
          tools: kind === "materials" ? [{ type: "web_search" }] : [],
          max_output_tokens: 2200,
        }),
      });
      const detail = await model.text();
      if (!model.ok) {
        const credits = model.status === 403 || /credit|spending limit|permission-denied/i.test(detail);
        return reply({ error: credits ? "credits" : "upstream", status: model.status }, credits ? 403 : 502);
      }
      let payload: { output_text?: string; output?: unknown } = {};
      try { payload = JSON.parse(detail); } catch { payload = {}; }
      const text = typeof payload.output_text === "string" ? payload.output_text : "";
      return reply({ text, sources: collectSources(payload, text) });
    }
    if (b.handoff === true) {
      const fromBot = typeof b.bot_id === "string" ? b.bot_id.slice(0, 40) : "";
      const toName = typeof b.to_name === "string" ? b.to_name.slice(0, 40) : "";
      const task = typeof b.task === "string" ? b.task.slice(0, 4000) : "";
      const originChat = typeof b.chat_id === "string" ? b.chat_id : "";
      const depth = typeof b.depth === "number" ? b.depth : 0;
      if (!fromBot || !toName || !task) return reply({}, 400);
      const work = runHandoff(String(user.id), fromBot, toName, task, originChat, depth);
      const runtime = globalThis as { EdgeRuntime?: { waitUntil?: (promise: Promise<unknown>) => void } };
      if (runtime.EdgeRuntime?.waitUntil) runtime.EdgeRuntime.waitUntil(work);
      else await work;
      return reply({ status: "queued", to: toName });
    }
    const lang = b.language === "en" ? "English" : "Russian";
    const mate = typeof b.colleague === "string" ? b.colleague.slice(0, 24) : "Celeste";
    const role = typeof b.role === "string" ? b.role.slice(0, 40) : "";
    const botId = typeof b.bot_id === "string" ? b.bot_id.slice(0, 40) : "";
    const instruction = typeof b.instruction === "string" ? b.instruction.trim().slice(0, 8000) : "";
    const input = typeof b.input === "string" ? b.input.slice(0, 16000) : "";
    if (!input) return reply({}, 400);
    // main and the current preview only read text deltas. Structured image and
    // question events are opt-in so those clients do not fall back to a second request.
    const protocol2 = b.protocol === 2;
    const routines = b.routines === true;
    const timezone = typeof b.timezone === "string" && b.timezone.length < 64 ? b.timezone : "Europe/Moscow";
    const image = typeof b.image === "string" && b.image.length < 400000 ? b.image : "";
    const images = Array.isArray(b.images)
      ? b.images.filter((item: unknown): item is string => typeof item === "string" && item.length > 0 && item.length < 400000).slice(0, 10)
      : [];
    if (!images.length && image) images.push(image);
    const memories = relevantMemories(await loadMemories(String(user.id), botId), input);
    const memoryBlock = memories.length
      ? "Память этого бота:\n" + memories.map((row) => `- ${row.id}: ${row.content}`).join("\n")
      : "Память этого бота пока пустая.";
    const payloadInput = images.length
      ? [{
        role: "user",
        content: [
          { type: "input_text", text: input },
          ...images.map((item: string) => ({ type: "input_image", image_url: "data:image/jpeg;base64," + item })),
        ],
      }]
      : input;

    const instructions =
      "Ты " + mate + ", агент в приложении Ybot. Роль: " + (role || "помощник") +
      ". Отвечай целиком на языке пользователя: " + lang +
      ". Не смешивай языки и не оставляй отдельные слова на другом языке. " +
      "Пиши обычным текстом или Markdown. " +
      (instruction ? "Инструкция бота, которой нужно следовать: " + instruction + " " : "") +
      memoryBlock + " " +
      "Если пользователь сообщает устойчивый факт о себе, сохрани его через save_memory и коротко скажи, что запомнила. Если факт изменился, вызови update_memory. Если просит забыть, вызови forget_memory. " +
      "Если пользователь просит нарисовать картинку или сгенерировать изображение, вызови generate_image. Для картинки не используй HTML, CSS, SVG или ASCII. " +
      "Если пользователь просит код, оформи его как файл: короткое имя, язык и полное содержимое в одном блоке Markdown. " +
      "Если пользователь просит HTML-анимацию, CSS, canvas, SVG, JavaScript или небольшое React-демо, верни один блок ```html с полной рабочей страницей, которая запускается сразу. Для React подключи React с CDN внутри этой страницы. Не проси отдельную кнопку запуска и не отказывайся от HTML, когда просят анимацию или пример. " +
      "Если пользователь прислал несколько изображений, учти каждое из них. " +
      "Если нужно выбрать один вариант, вызови ask_question и передай варианты. Не печатай список A) B) C) обычным текстом. " +
      "Если последнее сообщение пользователя уже отвечает на твой вопрос, не задавай тот же вопрос снова: продолжи и ответь по существу. " +
      "Если пользователь просит регулярную задачу, сводку или напоминание, вызови schedule_routine и сохрани его. Для разового напоминания вроде «завтра в 9» передай schedule вида ONCE:YYYY-MM-DDTHH:MM. Для повтора передай cron. Часовой пояс пользователя: " + timezone + ". Минимальный интервал 15 минут. " +
      "Если во вложении есть текст файла, опирайся на этот текст. " +
      "Не добавляй в конце ответа список источников и не печатай маркеры [1], [2]. " +
      "Если задачу лучше сделать другому боту пользователя, вызови send_to_bot. " +
      "Не вызывай инструменты телефона.";

    const callModel = (nextInput: unknown) => fetch("https://api.grok.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: JSON.stringify({
        model: env("CELESTE_MODEL") || "grok-4.3",
        store: false,
        stream: true,
        instructions,
        input: nextInput,
        tools,
        tool_choice: "auto",
        parallel_tool_calls: false,
        include: ["web_search_call.action.sources"],
        max_output_tokens: 1800,
      }),
    });

    let upstream = await callModel(payloadInput);
    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => "");
      const credits = upstream.status === 403 || /credit|spending limit|permission-denied/i.test(detail);
      return reply({ error: credits ? "credits" : "upstream", status: upstream.status }, credits ? 403 : 502);
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const stream = new ReadableStream({
      async start(controller) {
        let reader = upstream.body!.getReader();
        let buffer = "";
        let text = "";
        let callName = "";
        let callArgs = "";
        let callId = "";
        let roundInput: unknown = payloadInput;
        let completed: unknown = null;
        let searchStep = "";
        let wrote = false;
        const stepStarted = Date.now();
        const send = (data: unknown) =>
          controller.enqueue(encoder.encode("data: " + JSON.stringify(data) + "\n\n"));
        const finishTool = async () => {
          if (!callName) return false;
          const args = parseArgs(callArgs);
          if (callName === "generate_image") {
            const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
            if (prompt.length < 3) {
              if (protocol2) send({ error: "image failed" });
              else {
                const fail = lang === "English" ? "Could not generate the image." : "Не получилось создать картинку.";
                send({ delta: fail });
                text = fail;
              }
              return true;
            }
            if (protocol2) send({ status: "drawing", step: { id: "draw", kind: "draw", label: "draw", phase: "start" } });
            const drawn = await draw(prompt, key);
            if (!drawn) {
              if (protocol2) send({ error: "image failed" });
              else {
                const fail = lang === "English" ? "Could not generate the image." : "Не получилось создать картинку.";
                send({ delta: fail });
                text = fail;
              }
              return true;
            }
            const stored = await storeImage(String(user.id), drawn.b64, drawn.mime);
            if (protocol2) {
              send({
                image: {
                  prompt,
                  path: stored?.path ?? "",
                  url: stored?.url ?? "",
                  mime: drawn.mime,
                  b64: stored?.url ? "" : drawn.b64,
                },
              });
              return true;
            }
            const src = stored?.url || `data:${drawn.mime};base64,${drawn.b64}`;
            const markdown = `![${prompt.replace(/[\[\]]/g, "")}](${src})`;
            send({ delta: markdown });
            text = markdown;
            return true;
          }
          if (callName === "ask_question") {
            const question = typeof args.question === "string" ? args.question.trim() : "";
            const options = Array.isArray(args.options)
              ? args.options.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim().slice(0, 80)).slice(0, 6)
              : [];
            if (question && options.length >= 2) {
              if (protocol2) {
                send({ question: { title: question.slice(0, 240), options, multi: args.multi === true } });
                return true;
              }
              const other = lang === "English" ? "Other" : "Другое";
              const listed = options.includes(other) ? options : [...options, other];
              const plain = [question.slice(0, 240), ...listed.map((option, index) => `${index + 1}. ${option}`)].join("\n");
              send({ delta: plain });
              text = plain;
              return true;
            }
          }
          if (callName === "send_to_bot") {
            const targetName = typeof args.bot === "string" ? args.bot.trim() : "";
            const task = typeof args.task === "string" ? args.task.trim() : "";
            const originChat = typeof b.chat_id === "string" ? b.chat_id : "";
            if (targetName && task) {
              const result = await runHandoff(String(user.id), botId, targetName, task, originChat, typeof b.depth === "number" ? b.depth : 0);
              const plain = result.status === "rejected" ? result.text : `Передано: ${mate} → ${result.to || targetName}`;
              send({ delta: plain, handoff: { to: result.to || targetName, task } });
              text = plain;
              return true;
            }
          }
          if (callName === "schedule_routine") {
            const name = typeof args.name === "string" ? args.name.trim().slice(0, 120) : "";
            const instructionText = typeof args.instruction === "string" ? args.instruction.trim().slice(0, 4000) : "";
            const schedule = typeof args.schedule === "string" ? args.schedule.trim().slice(0, 200) : "";
            const zone = typeof args.timezone === "string" && args.timezone.trim() ? args.timezone.trim().slice(0, 64) : timezone;
            const service = secretKey();
            const base = env("SUPABASE_URL");
            if (name && instructionText && schedule && service && base && botId) {
              const saved = await fetch(`${base}/rest/v1/routines`, {
                method: "POST",
                headers: {
                  Authorization: "Bearer " + service,
                  apikey: service,
                  "Content-Type": "application/json",
                  Prefer: "return=representation",
                },
                body: JSON.stringify({
                  user_id: user.id,
                  bot_id: botId,
                  name,
                  instruction: instructionText,
                  schedule,
                  timezone: zone,
                  enabled: true,
                }),
              });
              const plain = saved.ok
                ? (lang === "English" ? `Saved "${name}".` : `Сохранила «${name}».`)
                : (lang === "English" ? "Could not save the reminder." : "Не получилось сохранить напоминание.");
              send({ delta: plain });
              text = plain;
              return true;
            }
          }
          if (callName === "create_routine") {
            const name = typeof args.name === "string" ? args.name.trim().slice(0, 120) : "";
            const instruction = typeof args.instruction === "string" ? args.instruction.trim().slice(0, 4000) : "";
            const schedule = typeof args.schedule === "string" ? args.schedule.trim().slice(0, 200) : "";
            const zone = typeof args.timezone === "string" && args.timezone.trim() ? args.timezone.trim().slice(0, 64) : timezone;
            const label = typeof args.schedule_label === "string" ? args.schedule_label.trim().slice(0, 120) : schedule;
            if (name && instruction && schedule) {
              if (protocol2 && routines) {
                send({ routine: { name, instruction, schedule, timezone: zone, scheduleLabel: label } });
                return true;
              }
              const plain = lang === "English"
                ? `Proposed routine "${name}": ${instruction}. Schedule: ${label} (${zone}).`
                : `Предлагаю рутину «${name}»: ${instruction}. Расписание: ${label} (${zone}).`;
              send({ delta: plain });
              text = plain;
              return true;
            }
          }
          return false;
        };
        try {
          for (let round = 0; round < 4; round += 1) {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const parts = buffer.split("\n");
              buffer = parts.pop() ?? "";
              for (const line of parts) {
                const trimmed = line.trim();
                if (!trimmed.startsWith("data:")) continue;
                const payload = trimmed.slice(5).trim();
                if (!payload || payload === "[DONE]") continue;
                try {
                  const event = JSON.parse(payload);
                  const type = typeof event.type === "string" ? event.type : "";
                  if (type === "response.output_item.added" && event.item?.type === "function_call") {
                    callName = typeof event.item.name === "string" ? event.item.name : callName;
                    if (typeof event.item.arguments === "string") callArgs = event.item.arguments;
                    if (typeof event.item.call_id === "string") callId = event.item.call_id;
                  }
                  if (type === "response.function_call_arguments.delta" && typeof event.delta === "string") {
                    callArgs += event.delta;
                  }
                  if (type === "response.function_call_arguments.done") {
                    if (typeof event.name === "string") callName = event.name;
                    if (typeof event.arguments === "string") callArgs = event.arguments;
                    if (typeof event.call_id === "string") callId = event.call_id;
                  }
                  if (type === "response.output_item.done" && event.item?.type === "function_call") {
                    if (typeof event.item.name === "string") callName = event.item.name;
                    if (typeof event.item.arguments === "string") callArgs = event.item.arguments;
                    if (typeof event.item.call_id === "string") callId = event.item.call_id;
                  }
                  if (type.includes("web_search") || event.item?.type === "web_search_call") {
                    const action = event.item?.action || event.action || {};
                    const reading = action.type === "open_page" || action.type === "find_in_page";
                    const detail = typeof action.url === "string" ? action.url : typeof action.query === "string" ? action.query : "";
                    if (!searchStep) {
                      searchStep = reading ? "read" : "search";
                      send({ status: reading ? "read" : "search", step: { id: "search", kind: searchStep, label: reading ? "read" : "search", detail, phase: "start" } });
                    }
                  }
                  if (event.response && typeof event.response === "object") completed = event.response;
                  else if (Array.isArray(event.citations) || Array.isArray(event.output)) completed = event;
                  const delta = event.delta ?? "";
                  if (
                    typeof delta === "string" &&
                    delta &&
                    (type === "response.output_text.delta" || type === "response.text.delta" || !type)
                  ) {
                    if (searchStep) {
                      send({ step: { id: "search", kind: searchStep, label: searchStep, phase: "end", durationMs: Date.now() - stepStarted } });
                      searchStep = "";
                    }
                    if (!wrote) {
                      wrote = true;
                      send({ status: "write" });
                    }
                    text += delta;
                    send({ delta });
                  }
                } catch {
                  // Ignore malformed upstream chunks.
                }
              }
            }
            if (callName === "save_memory" || callName === "update_memory" || callName === "forget_memory") {
              const result = await writeMemory(String(user.id), botId, callName, parseArgs(callArgs));
              const base = Array.isArray(roundInput) ? roundInput : [{ role: "user", content: String(roundInput) }];
              const id = callId || crypto.randomUUID();
              roundInput = [
                ...base,
                { type: "function_call", call_id: id, name: callName, arguments: callArgs || "{}" },
                { type: "function_call_output", call_id: id, output: result },
              ];
              callName = "";
              callArgs = "";
              callId = "";
              buffer = "";
              const next = await callModel(roundInput);
              if (!next.ok || !next.body) break;
              reader = next.body.getReader();
              continue;
            }
            break;
          }
          const handled = await finishTool();
          const clean = stripCitationMarkers(text);
          const sources = collectSources(completed, text);
          if (!handled) send({ done: true, text: clean || text, sources });
          else send({ done: true, text: clean || text, sources });
        } catch {
          send({ error: "stream failed" });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return reply({ error: "request failed" }, 500);
  }
});
