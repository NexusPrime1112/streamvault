import { MediaType, normalizeTmdbItem, TMDB_API, TmdbItem } from "./tmdb";

export type BrowseCategory = "trending" | "popular" | "top_rated" | "now_playing" | "upcoming";
export type MediaFilter = "all" | MediaType;

const TMDB_TOKEN =
  process.env.NEXT_PUBLIC_TMDB_READ_ACCESS_TOKEN ||
  "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJlNmQ3M2Y0ZWE2Y2JmY2NlMjU0N2NjNWExOTkyMTY0YSIsIm5iZiI6MTc5Nzg1MzA3MS4zMzIsInN1YiI6IjZiMjkwZjhmZGE5ZDk2YTlmODc0NDYxMiIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.LDbPa1hGUuklCNd57Z9ZYmycwLTdNzf4oDnnnOyeMcs";

const ENDPOINTS: Record<Exclude<BrowseCategory, "trending">, Record<MediaType, string>> = {
  popular: { movie: "/movie/popular", tv: "/tv/popular" },
  top_rated: { movie: "/movie/top_rated", tv: "/tv/top_rated" },
  now_playing: { movie: "/movie/now_playing", tv: "/tv/on_the_air" },
  upcoming: { movie: "/movie/upcoming", tv: "/tv/airing_today" }
};

async function tmdbGet(path: string) {
  const res = await fetch(`${TMDB_API}${path}`, {
    headers: {
      Authorization: `Bearer ${TMDB_TOKEN}`,
      accept: "application/json"
    }
  });
  if (!res.ok) {
    throw new Error(`TMDB returned ${res.status}.`);
  }
  return res.json();
}

export async function searchTmdb(query: string): Promise<{ results: TmdbItem[]; total: number }> {
  const q = query.trim();
  if (q.length < 2) throw new Error("Enter at least 2 characters.");
  const data = await tmdbGet(
    `/search/multi?query=${encodeURIComponent(q)}&include_adult=false&language=en-US&page=1`
  );
  const results = (data.results ?? [])
    .map((item: Record<string, any>) => normalizeTmdbItem(item))
    .filter((item: TmdbItem | null): item is TmdbItem => item !== null);
  return { results, total: data.total_results ?? results.length };
}

export async function discoverTmdb(
  category: BrowseCategory,
  type: MediaFilter,
  page = 1
): Promise<{ results: TmdbItem[]; page: number; totalPages: number; totalResults: number }> {
  const safePage = Math.max(1, Math.min(500, page));

  if (category === "trending") {
    const data = await tmdbGet(`/trending/${type}/week?language=en-US&page=${safePage}`);
    const results = (data.results ?? [])
      .map((item: Record<string, any>) => normalizeTmdbItem(item))
      .filter((item: TmdbItem | null): item is TmdbItem => item !== null);
    return {
      results,
      page: safePage,
      totalPages: Number(data.total_pages) || 1,
      totalResults: Number(data.total_results) || results.length
    };
  }

  const endpoints = ENDPOINTS[category];
  if (type !== "all") {
    const data = await tmdbGet(`${endpoints[type]}?language=en-US&page=${safePage}`);
    const results = (data.results ?? [])
      .map((item: Record<string, any>) => normalizeTmdbItem(item, type))
      .filter((item: TmdbItem | null): item is TmdbItem => item !== null);
    return {
      results,
      page: safePage,
      totalPages: Number(data.total_pages) || 1,
      totalResults: Number(data.total_results) || results.length
    };
  }

  const [moviesData, tvData] = await Promise.all([
    tmdbGet(`${endpoints.movie}?language=en-US&page=${safePage}`),
    tmdbGet(`${endpoints.tv}?language=en-US&page=${safePage}`)
  ]);

  const movieItems = (moviesData.results ?? [])
    .map((item: Record<string, any>) => normalizeTmdbItem(item, "movie"))
    .filter((item: TmdbItem | null): item is TmdbItem => item !== null);
  const tvItems = (tvData.results ?? [])
    .map((item: Record<string, any>) => normalizeTmdbItem(item, "tv"))
    .filter((item: TmdbItem | null): item is TmdbItem => item !== null);

  const merged = [...movieItems, ...tvItems].sort((a, b) =>
    category === "top_rated"
      ? (b.voteAverage || 0) - (a.voteAverage || 0) || (b.voteCount || 0) - (a.voteCount || 0)
      : (b.popularity || 0) - (a.popularity || 0)
  );

  return {
    results: merged,
    page: safePage,
    totalPages: Math.max(Number(moviesData.total_pages) || 1, Number(tvData.total_pages) || 1),
    totalResults: (Number(moviesData.total_results) || movieItems.length) + (Number(tvData.total_results) || tvItems.length)
  };
}

export async function verifyTmdb(id: number, type: MediaType) {
  const d = await tmdbGet(`/${type}/${id}?language=en-US`);
  return {
    id: d.id as number,
    mediaType: type,
    title: (type === "movie" ? d.title : d.name) as string,
    originalTitle: (type === "movie" ? d.original_title : d.original_name) as string,
    date: (d.release_date || d.first_air_date || "") as string,
    overview: (d.overview || "") as string,
    posterPath: (d.poster_path ?? null) as string | null,
    backdropPath: (d.backdrop_path ?? null) as string | null,
    status: d.status as string | undefined,
    runtime: d.runtime as number | undefined,
    numberOfSeasons: d.number_of_seasons as number | undefined
  };
}

export async function discoverTmdbGenre(
  type: MediaType,
  genreId: number,
  page = 1
): Promise<{ results: TmdbItem[]; page: number; totalPages: number; totalResults: number }> {
  const safePage = Math.max(1, Math.min(500, page));
  const data = await tmdbGet(
    `/discover/${type}?with_genres=${genreId}&sort_by=popularity.desc&include_adult=false&language=en-US&page=${safePage}`
  );
  const results = (data.results ?? [])
    .map((item: Record<string, any>) => normalizeTmdbItem(item, type))
    .filter((item: TmdbItem | null): item is TmdbItem => item !== null);
  return {
    results,
    page: safePage,
    totalPages: Math.min(500, Number(data.total_pages) || 1),
    totalResults: Number(data.total_results) || results.length
  };
}
