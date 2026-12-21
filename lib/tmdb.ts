export const TMDB_API = "https://api.themoviedb.org/3";

export type MediaType = "movie" | "tv";

export type TmdbItem = {
  id: number;
  mediaType: MediaType;
  title: string;
  originalTitle?: string;
  date: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  language?: string;
  popularity?: number;
  voteAverage?: number;
  voteCount?: number;
};

/**
 * Normalizes a raw TMDB movie or TV record into the shared app shape.
 */
export function normalizeTmdbItem(item: Record<string, any>, fallbackType?: MediaType): TmdbItem | null {
  const mediaType = (item.media_type || fallbackType) as MediaType | undefined;
  if (mediaType !== "movie" && mediaType !== "tv") return null;

  return {
    id: item.id,
    mediaType,
    title: mediaType === "movie" ? item.title : item.name,
    originalTitle: mediaType === "movie" ? item.original_title : item.original_name,
    date: item.release_date || item.first_air_date || "",
    overview: item.overview || "",
    posterPath: item.poster_path ?? null,
    backdropPath: item.backdrop_path ?? null,
    language: item.original_language,
    popularity: item.popularity,
    voteAverage: item.vote_average,
    voteCount: item.vote_count
  };
}

/**
 * Fetches a TMDB v3 endpoint using the server-side Read Access Token.
 */
export async function fetchTmdb(path: string, token: string) {
  return fetch(`${TMDB_API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
    cache: "no-store"
  });
}
