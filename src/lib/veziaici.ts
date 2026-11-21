/**
 * VeziAici.NET — catalog de emisiuni și seriale românești.
 * Accesăm API-ul WordPress public (wp-json) pentru METADATE (titluri, date, thumb-uri)
 * și extragem URL-urile playerelor publice (vkvideo, vidmoly etc.) pe care le randăm
 * ca embed-uri — identic cu restul surselor embed din aplicație.
 * Nu găzduim și nu descărcăm fișiere.
 */

const WP = "https://veziaici.net/wp-json/wp/v2";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const REVALIDATE = 1800; // 30 min — emisiunile apar zilnic, dar nu în fiecare secundă

export interface VzShow {
  id: number;
  name: string;
  slug: string;
  count: number;
  parent: number;
  parentName: string;
}

export interface VzEpisode {
  id: number;
  title: string;
  date: string;
  link: string;
  thumb: string | null;
  excerpt: string;
}

export interface VzServer {
  label: string;
  kind: string;
  url: string;
}

export interface VzPostDetail {
  id: number;
  title: string;
  date: string;
  thumb: string | null;
  servers: VzServer[];
  link: string;
}

async function wpFetch<T>(path: string, revalidate = REVALIDATE): Promise<T | null> {
  try {
    const res = await fetch(`${WP}${path}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      next: { revalidate },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#0?38;|&amp;/g, "&")
    .replace(/&#0?8217;|&rsquo;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&#0?8211;|&ndash;/g, "–")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function hostKind(url: string): { kind: string; label: string } {
  if (url.includes("vkvideo.ru") || url.includes("vk.com")) return { kind: "vk", label: "VK Video" };
  if (url.includes("vidmoly")) return { kind: "vidmoly", label: "Vidmoly" };
  if (url.includes("ok.ru")) return { kind: "ok", label: "OK.ru" };
  if (url.includes("dailymotion")) return { kind: "dm", label: "Dailymotion" };
  if (url.includes("youtube") || url.includes("youtu.be")) return { kind: "yt", label: "YouTube" };
  if (url.includes("mp4upload")) return { kind: "mp4up", label: "MP4Upload" };
  if (url.includes("dood")) return { kind: "dood", label: "Dood" };
  if (url.includes("streamtape")) return { kind: "st", label: "Streamtape" };
  return { kind: "other", label: "Server" };
}

/** Toate emisiunile (categorii cu conținut), grupate pe secțiune. */
export async function vzShows(): Promise<VzShow[]> {
  const cats = await wpFetch<Array<{ id: number; name: string; slug: string; count: number; parent: number }>>("/categories?per_page=100&orderby=count&order=desc");
  if (!cats) return [];
  const byId = new Map(cats.map((c) => [c.id, c]));
  return cats
    .filter((c) => c.count > 0 && byId.get(c.parent))
    .map((c) => ({
      id: c.id,
      name: decodeEntities(c.name).replace(/ Online( Integral| Emisiune| in Reluare| Emisiune Online).*$/i, "").trim() || decodeEntities(c.name),
      slug: c.slug,
      count: c.count,
      parent: c.parent,
      parentName: decodeEntities(byId.get(c.parent)?.name || "").replace(/ Online.*$/i, "").trim(),
    }))
    .sort((a, b) => a.parentName.localeCompare(b.parentName, "ro") || b.count - a.count);
}

/** Prima imagine de conținut (thumb-ul episoadelor e în content, nu în _embed — site-ul lor nu inlinează _embed). */
function thumbFromHtml(html: string): string | null {
  const m = html.match(/(?:data-lazy-src|src)=["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i);
  return m ? m[1] : null;
}

function extractThumb(post: Record<string, unknown>): string | null {
  const embed = (post._embed as Record<string, unknown> | undefined)?.["wp:featuredmedia"] as Array<{ source_url?: string; media_details?: { sizes?: Record<string, { source_url: string }> } }> | undefined;
  const m = embed?.[0];
  if (!m) return null;
  return m.media_details?.sizes?.medium?.source_url || m.source_url || null;
}

/** Episoadele unei emisiuni (categorii), ordonate de la cel mai recent. */
export async function vzEpisodes(catId: number, page = 1, perPage = 15): Promise<{ episodes: VzEpisode[]; total: number; totalPages: number } | null> {
  const res = await fetch(`${WP}/posts?categories=${catId}&page=${page}&per_page=${perPage}&orderby=date&order=desc&_fields=id,title,date,link,excerpt,content`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    next: { revalidate: REVALIDATE },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const raw = (await res.json()) as Array<Record<string, unknown>>;
  const total = Number(res.headers.get("x-wp-total") || raw.length);
  const totalPages = Number(res.headers.get("x-wp-totalpages") || 1);
  return {
    total,
    totalPages,
    episodes: raw.map((p) => ({
      id: p.id as number,
      title: decodeEntities((p.title as { rendered: string }).rendered),
      date: p.date as string,
      link: p.link as string,
      thumb: extractThumb(p) || thumbFromHtml((p.content as { rendered?: string })?.rendered || ""),
      excerpt: decodeEntities((p.excerpt as { rendered: string }).rendered).replace(/<[^>]+>/g, "").slice(0, 160),
    })),
  };
}

/** Detaliu episod: extrage player-ele publice din conținut. */
export async function vzPost(id: number): Promise<VzPostDetail | null> {
  const p = await wpFetch<Record<string, unknown>>(`/posts/${id}?_embed`, 900);
  if (!p) return null;
  const content = ((p.content as { rendered?: string })?.rendered || "") as string;
  const urls = new Map<string, VzServer>();
  const seen = new Set<string>();
  const re = /(?:data-lazy-src|src)=["'](https?:\/\/[^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    let url = decodeEntities(m[1]);
    if (!/video_ext|embed|\/e\/|play|iframe|player/i.test(url) && !/\.(mp4|m3u8)/i.test(url)) continue;
    if (/googletagmanager|google-analytics|gmpg|gravatar|wp-|fonts\.|adservice|doubleclick/i.test(url)) continue;
    const { kind, label } = hostKind(url);
    if (kind === "other") continue;
    url = url.replace(/&#038;/g, "&");
    if (seen.has(url)) continue;
    seen.add(url);
    const n = [...urls.values()].filter((s) => s.kind === kind).length + 1;
    urls.set(url, { label: kind === "vk" && n > 1 ? `${label} ${n}` : label, kind, url });
  }
  return {
    id: p.id as number,
    title: decodeEntities((p.title as { rendered: string }).rendered),
    date: p.date as string,
    thumb: extractThumb(p) || thumbFromHtml(content),
    servers: [...urls.values()],
    link: p.link as string,
  };
}

/** Căutare în episoadele VeziAici. */
export async function vzSearch(q: string, perPage = 10): Promise<VzEpisode[]> {
  const raw = await wpFetch<Array<Record<string, unknown>>>(`/posts?search=${encodeURIComponent(q)}&per_page=${perPage}&orderby=relevance&_embed`);
  if (!raw) return [];
  return raw.map((p) => ({
    id: p.id as number,
    title: decodeEntities((p.title as { rendered: string }).rendered),
    date: p.date as string,
    link: p.link as string,
    thumb: extractThumb(p) || thumbFromHtml((p.content as { rendered?: string })?.rendered || ""),
    excerpt: decodeEntities((p.excerpt as { rendered: string }).rendered).replace(/<[^>]+>/g, "").slice(0, 160),
  }));
}

/** Thumb-ul cel mai recent episod dintr-o emisiune (pentru afișul din grid). */
export async function vzShowPoster(catId: number): Promise<string | null> {
  const raw = await wpFetch<Array<Record<string, unknown>>>(`/posts?categories=${catId}&per_page=1&orderby=date&order=desc&_fields=id,content`, 3600);
  return raw ? thumbFromHtml((raw[0].content as { rendered?: string })?.rendered || "") : null;
}
