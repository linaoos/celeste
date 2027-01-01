export type SourceRef = {
  url: string;
  title: string;
  domain: string;
};

export function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function faviconUrl(domain: string) {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

export function sourcesLabel(count: number, lang: "ru" | "en") {
  if (lang === "en") return count === 1 ? "1 source" : `${count} sources`;
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} источник`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} источника`;
  return `${count} источников`;
}

export function readSources(value: unknown): SourceRef[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const sources: SourceRef[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const url = "url" in item && typeof item.url === "string" ? item.url : "";
    if (!/^https?:\/\//.test(url) || seen.has(url)) continue;
    seen.add(url);
    const domain = "domain" in item && typeof item.domain === "string" && item.domain ? item.domain : domainOf(url);
    const title = "title" in item && typeof item.title === "string" && item.title.trim() ? item.title.trim() : domain;
    sources.push({ url, title, domain });
  }
  return sources;
}

export function extractSourcesFromText(text: string): SourceRef[] {
  const found: SourceRef[] = [];
  const seen = new Set<string>();
  const pattern = /\[\[?\d+\]?\]\((https?:\/\/[^)\s]+)\)|\[[^\]]+\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s)]+)/g;
  for (const match of text.matchAll(pattern)) {
    const url = match[1] || match[2] || match[3] || "";
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const domain = domainOf(url);
    found.push({ url, title: domain, domain });
  }
  return found;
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
