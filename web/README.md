# Ybot web

Веб-клиент Ybot. Подробности запуска — в корневом `README.md`. Исследование стека — в `RESEARCH.md`.

## Vercel

- Root Directory: `web`
- Framework: Next.js, определяется автоматически
- Build Command: `npm run build`
- Output: стандартный для Next.js
- `vercel.json` не нужен

Переменные окружения:

| Name | Public | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | `https://udncafnqdbjlasdhdwiu.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | publishable key проекта |

Сервисный ключ и `GROK_API_KEY` в Vercel не задавайте.

```sh
cp .env.example .env.local
npm install
npm run dev
```

Проверки: `npm run lint`, `npm run typecheck`, `npm run build`.
Дымовой тест регистрации: поднимите приложение и выполните `npm run test:e2e`.
