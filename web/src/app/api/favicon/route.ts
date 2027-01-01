const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

function letterSvg(domain: string) {
  const letter = (domain.replace(/^www\./, "").slice(0, 1) || "?").toUpperCase();
  const safe = letter.replace(/[^A-Z0-9?]/g, "?");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#2c2c2e"/><text x="32" y="41" text-anchor="middle" fill="#d8d8de" font-size="28" font-family="sans-serif">${safe}</text></svg>`;
}

function imageResponse(body: BodyInit, type: string) {
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}

export async function GET(request: Request) {
  const domain = new URL(request.url).searchParams.get("domain")?.trim().toLowerCase() ?? "";
  if (!DOMAIN.test(domain)) return imageResponse(letterSvg(domain), "image/svg+xml");

  try {
    const upstream = await fetch(
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
      { redirect: "follow", signal: AbortSignal.timeout(4000) },
    );
    const type = upstream.headers.get("content-type") ?? "";
    if (upstream.ok && type.startsWith("image/")) {
      return imageResponse(await upstream.arrayBuffer(), type);
    }
  } catch {
    // Fall through to the generated letter.
  }
  return imageResponse(letterSvg(domain), "image/svg+xml");
}
