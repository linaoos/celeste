import Link from "next/link";

export default function PreviewLibrary() {
  return (
    <main className="h-dvh overflow-auto bg-ink px-4 py-5">
      <div className="mb-5 flex items-center gap-3">
        <Link href="/preview" className="grid h-10 w-10 place-items-center rounded-full bg-panel">‹</Link>
        <h1 className="text-[28px] font-semibold">Библиотека</h1>
      </div>
      <article className="rounded-[22px] bg-panel p-4">
        <h2 className="font-semibold">Карточка Celeste</h2>
        <p className="mt-1 text-mute">Сохранённые ответы и факты появятся здесь.</p>
      </article>
    </main>
  );
}
