export type SourceRef = { url: string; title: string; domain: string };

function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function add(found: Map<string, SourceRef>, url: string, title?: string) {
  if (!/^https?:\/\//.test(url) || found.has(url)) return;
  const domain = domainOf(url);
  const label = title && title !== url && !/^\d+$/.test(title) ? title : domain;
  found.set(url, { url, title: label, domain });
}

export function collectSources(payload: unknown, text: string): SourceRef[] {
  const found = new Map<string, SourceRef>();
  const root = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const output = Array.isArray(root.output) ? root.output : [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (row.type === "message" && Array.isArray(row.content)) {
      for (const part of row.content) {
        if (!part || typeof part !== "object") continue;
        const annotations = (part as { annotations?: unknown }).annotations;
        if (!Array.isArray(annotations)) continue;
        for (const annotation of annotations) {
          if (!annotation || typeof annotation !== "object") continue;
          const cite = annotation as { type?: string; url?: string; title?: string };
          if (cite.type === "url_citation" && typeof cite.url === "string") add(found, cite.url, cite.title);
        }
      }
    }
    if (row.type === "web_search_call") {
      const action = row.action && typeof row.action === "object" ? row.action as { sources?: unknown; url?: string } : null;
      if (typeof action?.url === "string") add(found, action.url);
      if (Array.isArray(action?.sources)) {
        for (const source of action.sources) {
          if (!source || typeof source !== "object") continue;
          const entry = source as { url?: string; title?: string };
          if (typeof entry.url === "string") add(found, entry.url, entry.title);
        }
      }
    }
  }
  if (found.size === 0 && Array.isArray(root.citations)) {
    for (const citation of root.citations) {
      if (typeof citation === "string") add(found, citation);
    }
  }
  if (found.size === 0) {
    const pattern = /\[\[?\d+\]?\]\((https?:\/\/[^)\s]+)\)/g;
    for (const match of text.matchAll(pattern)) add(found, match[1] || "");
  }
  return [...found.values()].slice(0, 12);
}

export function stripCitationMarkers(text: string) {
  return text
    .replace(/\[\[\d+\]\]\([^)]+\)/g, "")
    .replace(/\[(\d+)\]\((https?:\/\/[^)]+)\)/g, "")
    .replace(/\s*\[\d+\]/g, "")
    .replace(/\n{0,2}(?:\*\*)?(?:Sources|Источники|Источник)(?:\*\*)?:?\s*\n(?:[-*]\s+.*\n?)+/gi, "")
    .replace(/(?:^|\n)\s*(?:\*\*)?(?:Sources|Источники|Источник)(?:\*\*)?:\s*[^\n]+/gi, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
