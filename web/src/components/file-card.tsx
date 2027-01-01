"use client";

import { Check, Copy, Download, FileCode } from "lucide-react";
import { useMemo, useState } from "react";
import { t, type Lang } from "@/lib/i18n";

export type CodeFile = {
  name: string;
  language: string;
  content: string;
};

const EXT: Record<string, string> = {
  html: "html",
  htm: "html",
  css: "css",
  js: "js",
  javascript: "js",
  jsx: "jsx",
  ts: "ts",
  tsx: "tsx",
  py: "py",
  python: "py",
  json: "json",
  svg: "svg",
  md: "md",
  markdown: "md",
};

export function fileFromFence(language: string, content: string, index: number): CodeFile {
  const lang = language.trim().toLowerCase() || "txt";
  const ext = EXT[lang] || "txt";
  const base = lang === "html" || lang === "htm" ? "preview" : lang || "code";
  return { name: `${base}${index > 0 ? `-${index + 1}` : ""}.${ext}`, language: lang, content };
}

export function isRunnable(file: CodeFile) {
  const text = file.content.trim();
  if (["html", "htm", "svg", "css", "js", "javascript", "jsx", "tsx"].includes(file.language)) return true;
  return /^<!doctype html/i.test(text) || /^<html[\s>]/i.test(text) || /^<svg[\s>]/i.test(text);
}

function previewDoc(file: CodeFile) {
  const text = file.content.trim();
  if (file.language === "svg" || /^<svg[\s>]/i.test(text)) {
    return `<!doctype html><html><body style="margin:0;background:#0b0b0d;display:grid;place-items:center;min-height:100vh">${text}</body></html>`;
  }
  if (file.language === "css") {
    return `<!doctype html><html><head><style>html,body{margin:0;min-height:100%;background:#0b0b0d;color:#f5f5f7;font:16px/1.4 sans-serif}${text}</style></head><body><main class="demo"><div class="box"></div><p>Пример</p></main></body></html>`;
  }
  if (file.language === "js" || file.language === "javascript") {
    return `<!doctype html><html><body style="margin:0;background:#0b0b0d;color:#f5f5f7"><canvas id="stage" width="640" height="360"></canvas><script>try{${text}\n}catch(error){document.body.textContent=String(error)}</script></body></html>`;
  }
  if (file.language === "jsx" || file.language === "tsx") {
    return `<!doctype html><html><body style="margin:0;background:#0b0b0d;color:#f5f5f7"><div id="root"></div><script src="https://unpkg.com/react@18/umd/react.production.min.js"></script><script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script><script src="https://unpkg.com/@babel/standalone/babel.min.js"></script><script type="text/babel" data-presets="react">${text}\nconst mount=document.getElementById("root"); if(typeof App==="function"){ReactDOM.createRoot(mount).render(React.createElement(App));}</script></body></html>`;
  }
  return text;
}

function sizeLabel(content: string) {
  const bytes = new TextEncoder().encode(content).length;
  if (bytes < 1024) return `${bytes} Б`;
  return `${(bytes / 1024).toFixed(1)} КБ`;
}

export function LivePreview({ file }: { file: CodeFile }) {
  const doc = useMemo(() => previewDoc(file), [file]);
  return (
    <iframe
      title={file.name}
      data-testid="live-preview"
      sandbox="allow-scripts"
      className="h-64 w-full rounded-[20px] bg-white"
      srcDoc={doc}
    />
  );
}

export function FileCard({ lang, file }: { lang: Lang; file: CodeFile }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  function download() {
    const blob = new Blob([file.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="overflow-hidden rounded-2xl bg-[#161618]" data-testid="file-card">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-raised text-mute">
          <FileCode size={16} />
        </span>
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen((value) => !value)}>
          <div className="truncate text-[14px]">{file.name}</div>
          <div className="text-[12px] text-mute">
            {file.language} · {sizeLabel(file.content)}
          </div>
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded-full text-mute"
          aria-label={copied ? t(lang, "copied") : t(lang, "copy")}
          onClick={() => {
            void navigator.clipboard.writeText(file.content);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
        </button>
        <button type="button" className="grid h-8 w-8 place-items-center rounded-full text-mute" aria-label={t(lang, "download")} onClick={download}>
          <Download size={15} />
        </button>
      </div>
      {open && <pre className="max-h-64 overflow-auto border-t border-white/5 px-3 py-3 text-[12px] leading-5 text-mute">{file.content}</pre>}
    </div>
  );
}
