import Link from "next/link";

export default function PreviewProjects() {
  return (
    <main className="min-h-dvh bg-ink px-4 py-5">
      <Link href="/preview" className="text-mute">‹ Чат</Link>
      <h1 className="mt-4 text-[28px] font-semibold">Проекты</h1>
      <article className="mt-4 rounded-[22px] bg-panel p-4">
        <h2 className="font-semibold">Веб-клиент Ybot</h2>
        <p className="mt-1 text-mute">Первый проект в браузере.</p>
      </article>
    </main>
  );
}
