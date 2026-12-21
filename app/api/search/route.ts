import { NextRequest, NextResponse } from "next/server";
import { fetchTmdb, normalizeTmdbItem, TmdbItem } from "@/lib/tmdb";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q")?.trim();
  if (!query || query.length < 2) {
    return NextResponse.json({ error: "Enter at least 2 characters." }, { status: 400 });
  }

  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) {
    return NextResponse.json(
      { error: "TMDB is not configured. Add TMDB_READ_ACCESS_TOKEN to .env.local and restart the app." },
      { status: 503 }
    );
  }

  try {
    const response = await fetchTmdb(
      `/search/multi?query=${encodeURIComponent(query)}&include_adult=false&language=en-US&page=1`,
      token
    );
    if (!response.ok) {
      const detail = await response.text();
      return NextResponse.json(
        { error: `TMDB returned ${response.status}. Check your access token.`, detail },
        { status: response.status }
      );
    }
    const data = await response.json();
    const results = (data.results ?? [])
      .map((item: Record<string, any>) => normalizeTmdbItem(item))
      .filter((item: TmdbItem | null): item is TmdbItem => item !== null);

    return NextResponse.json({ results, total: data.total_results ?? results.length });
  } catch {
    return NextResponse.json({ error: "Could not connect to TMDB. Try again." }, { status: 502 });
  }
}
