import { NextResponse } from "next/server";
import { vzShows, vzEpisodes, vzPost, vzSearch } from "@/lib/veziaici";

export const dynamic = "force-dynamic";

/**
 * Proxy pentru catalogul VeziAici.NET (API WordPress public).
 * ?mode=shows | ?mode=episodes&cat=<id>&page=<n> | ?mode=post&id=<id> | ?mode=search&q=<text>
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "shows";
  const origin = request.headers.get("origin") || "*";

  const headers = {
    "Access-Control-Allow-Origin": origin === "null" ? "*" : origin,
    "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800",
  };

  try {
    if (mode === "shows") {
      const shows = await vzShows();
      return NextResponse.json({ shows }, { headers });
    }
    if (mode === "episodes") {
      const cat = Number(searchParams.get("cat") || 0);
      const page = Math.max(1, Number(searchParams.get("page") || 1));
      if (!cat) return NextResponse.json({ error: "cat lipsește" }, { status: 400, headers });
      const data = await vzEpisodes(cat, page);
      if (!data) return NextResponse.json({ error: "veziaici.net nu a răspuns" }, { status: 502, headers });
      return NextResponse.json(data, { headers });
    }
    if (mode === "post") {
      const id = Number(searchParams.get("id") || 0);
      if (!id) return NextResponse.json({ error: "id lipsește" }, { status: 400, headers });
      const data = await vzPost(id);
      if (!data) return NextResponse.json({ error: "episodul nu a fost găsit" }, { status: 404, headers });
      return NextResponse.json(data, { headers });
    }
    if (mode === "search") {
      const q = (searchParams.get("q") || "").slice(0, 80);
      if (q.length < 2) return NextResponse.json({ episodes: [] }, { headers });
      const episodes = await vzSearch(q);
      return NextResponse.json({ episodes }, { headers });
    }
    return NextResponse.json({ error: "mod necunoscut" }, { status: 400, headers });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message.slice(0, 120) }, { status: 502, headers });
  }
}
