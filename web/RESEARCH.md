# Web client research

Celeste / Ybot needs a browser client that can sit next to the existing Android app and the same Supabase project. The target UX is a multi-bot personal assistant: welcome, email auth, first-run question cards, dark chat, left drawer, pinned bots, automations, library, and projects.

This note records the products and repositories reviewed, then the stack chosen for `web/`.

## Products and repositories reviewed

| Product | Repo / docs | Web stack | What mattered for Ybot |
| --- | --- | --- | --- |
| LobeChat / LobeHub | [lobehub/lobehub](https://github.com/lobehub/lobehub) | Next.js 16, React 19, TypeScript, Zustand, SWR, i18n | Multi-session assistant workspace, agent list, settings. UI kit is Ant Design, not Tailwind. |
| Open WebUI | [open-webui/open-webui](https://github.com/open-webui/open-webui) | SvelteKit, Tailwind, Python FastAPI | Strong self-hosted chat, model switching, sidebar history. Different language and backend from this repo. |
| LibreChat | [LibreChat-AI/LibreChat](https://github.com/LibreChat-AI/LibreChat) | React + Vite, Tailwind, Node/Express, MongoDB | Agents, projects, scheduled chats, voice. Heavier monorepo than a first web parity pass needs. |
| Vercel Chatbot (AI Chatbot) | [vercel/chatbot](https://github.com/vercel/chatbot) | Next.js App Router, TypeScript, Tailwind, shadcn/ui, Radix, AI SDK | Mainstream hosted chat template: App Router, streaming hooks, accessible primitives. |
| assistant-ui | [assistant-ui/assistant-ui](https://github.com/assistant-ui/assistant-ui) | React, shadcn registry, Vercel AI SDK adapters | Production chat primitives (thread, composer, attachments). Default ChatGPT chrome does not match the screenshot layout. |
| Kortix Suna | [kortix-ai/suna](https://github.com/kortix-ai/suna) | Next.js, Tailwind, Zustand, TanStack Query, **Supabase auth/Postgres** | Closest backend match: Next.js client + Supabase sessions, agent threads, tool activity in chat. |
| OpenHands Agent Canvas | [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands) | React, TypeScript, Vite, Zustand, TanStack Query | Conversation + automation surfaces, i18n bundles. Coding-agent layout, not a personal assistant. |
| OpenManus web UIs | community Next.js fronts, e.g. OpenManus-Web | Next.js, Tailwind, Zustand, SSE | Chat + projects + workspace pattern; official OpenManus itself is CLI-first. |

## Chosen stack

- **Next.js App Router + TypeScript.** Same default as Vercel Chatbot, LobeHub, Kortix, and most current assistant products. Server routes can proxy Supabase Edge Functions.
- **Tailwind CSS.** Used by LibreChat, Open WebUI, Vercel Chatbot, Kortix, and OpenManus web fronts. Lets the dark assistant layout stay custom without fighting a component kit.
- **shadcn-style primitives** (`clsx` + `tailwind-merge`, Radix-like local components). Vercel Chatbot and assistant-ui both sit on this pattern. The screenshot chrome is custom, so the app owns the visual components and keeps the utility helpers.
- **Supabase JS + `@supabase/ssr`.** Auth already lives in this project (email). Kortix uses the same pairing. The browser talks to PostgREST with the user JWT; RLS stays `auth.uid()`.
- **Existing `celeste-chat` Edge Function.** Chat stays on the owner-gated function already deployed for Android. The live function is request/response JSON (`speak`, `show_card`, `ask_user`, `web_search`, …), not an AI SDK token stream. The web client therefore runs a short tool loop and shows tool-activity lines. Token streaming is not available without changing that function.
- **Same-origin `/api/chat` and `/api/voice` proxies.** The deployed function answers `OPTIONS` with 405 and no CORS headers, so the browser cannot call it directly. The Next.js route forwards the user access token. The functions verify that the caller is a signed-in user. The owner removed the `CELESTE_OWNER_ID` comparison on purpose for private testing.
- **Zustand** for drawer, active bot, and composer state, as in LobeHub, Kortix, and OpenHands.
- **Russian default copy, English dictionary ready.** Matches the Android `settings.language` field.

## What was not chosen

- SvelteKit (Open WebUI) would split the repo across two frontend languages.
- Vue 3 / Nuxt + lucide-vue-next was considered after the owner named Lucide. The web client was already implemented and committed on Next.js + React, so the Vue rewrite was skipped. Icons use **lucide-react**, the React package of the same Lucide set.
- assistant-ui / AI SDK `useChat` expect a streaming UI message protocol the current Edge Function does not speak.
- A new model gateway would duplicate `celeste-chat` and risk moving the Grok key into the web app.

## Brand constraint

The product name is **Ybot**. **Celeste** is the default agent a free user gets on signup and can rename. Layout, spacing, dark theme, question cards, drawer, and composer follow the reference assistant UX. The official mark is the glowing blue Y on a dark rounded square, recreated as SVG. Welcome decorations are original Lucide-icon blobs, not copied mascot art.
