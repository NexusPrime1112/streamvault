import { NextRequest, NextResponse } from "next/server";
import { fetchTmdb, MediaType, normalizeTmdbItem, TmdbItem } from "@/lib/tmdb";

type Category = "trending" | "popular" | "top_rated" | "now_playing" | "upcoming";
type FilterType = "all" | MediaType;

const VALID_CATEGORIES = new Set<Category>(["trending", "popular", "top_rated", "now_playing", "upcoming"]);
const VALID_TYPES = new Set<FilterType>(["all", "movie", "tv"]);

const ENDPOINTS: Record<Exclude<Category, "trending">, Record<MediaType, string>> = {
  popular: { movie: "/movie/popular", tv: "/tv/popular" },
  top_rated: { movie: "/movie/top_rated", tv: "/tv/top_rated" },
  now_playing: { movie: "/movie/now_playing", tv: "/tv/on_the_air" },
  upcoming: { movie: "/movie/upcoming", tv: "/tv/airing_today" }
};

async function loadFeed(path: string, token: string, fallbackType?: MediaType) {
  const res = await fetchTmdb(path, token);
  if (!res.ok) {
    const detail = await res.text();
    throw { status: res.status, detail };
  }
  const data = await res.json();
  const items = (data.results ?? [])
    .map((item: Record<string, any>) => normalizeTmdbItem(item, fallbackType))
    .filter((item: TmdbItem | null): item is TmdbItem => item !== null);

  return {
    items,
    totalPages: Number(data.total_pages) || 1,
    totalResults: Number(data.total_results) || items.length
  };
}

export async function GET(req: NextRequest) {
  const rawCategory = (req.nextUrl.searchParams.get("category") || "trending") as Category;
  const rawType = (req.nextUrl.searchParams.get("type") || "all") as FilterType;
  const page = Math.max(1, Math.min(500, Number(req.nextUrl.searchParams.get("page") || "1") || 1));

  const category: Category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : "trending";
  const type: FilterType = VALID_TYPES.has(rawType) ? rawType : "all";

  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) {
    return NextResponse.json(
      { error: "TMDB is not configured. Add TMDB_READ_ACCESS_TOKEN to .env.local and restart the app." },
      { status: 503 }
    );
  }

  try {
    if (category === "trending") {
      const feed = await loadFeed(`/trending/${type}/week?language=en-US&page=${page}`, token);
      return NextResponse.json({
        results: feed.items,
        page,
        totalPages: feed.totalPages,
        totalResults: feed.totalResults
      });
    }

    const endpoints = ENDPOINTS[category];
    if (type !== "all") {
      const feed = await loadFeed(`${endpoints[type]}?language=en-US&page=${page}`, token, type);
      return NextResponse.json({
        results: feed.items,
        page,
        totalPages: feed.totalPages,
        totalResults: feed.totalResults
      });
    }

    const [movies, tv] = await Promise.all([
      loadFeed(`${endpoints.movie}?language=en-US&page=${page}`, token, "movie"),
      loadFeed(`${endpoints.tv}?language=en-US&page=${page}`, token, "tv")
    ]);

    const merged = [...movies.items, ...tv.items].sort((a, b) =>
      category === "top_rated"
        ? (b.voteAverage || 0) - (a.voteAverage || 0) || (b.voteCount || 0) - (a.voteCount || 0)
        : (b.popularity || 0) - (a.popularity || 0)
    );

    return NextResponse.json({
      results: merged,
      page,
      totalPages: Math.max(movies.totalPages, tv.totalPages),
      totalResults: movies.totalResults + tv.totalResults
    });
  } catch (err: any) {
    if (err?.status) {
      return NextResponse.json(
        { error: `TMDB returned ${err.status}. Check your access token.`, detail: err.detail },
        { status: err.status }
      );
    }
    return NextResponse.json({ error: "Could not connect to TMDB. Try again." }, { status: 502 });
  }
}
