const ANILIST_API = "https://graphql.anilist.co";

export type AnimeCategory = "trending" | "popular" | "top_rated" | "airing" | "upcoming";

export type AnimeItem = {
  id: number; // Official MyAnimeList ID (idMal)
  mediaType: "anime";
  title: string;
  originalTitle?: string;
  date: string;
  overview: string;
  posterUrl: string | null;
  voteAverage?: number;
  episodes?: number | null;
};

const MEDIA_FIELDS = `
  idMal
  title { english romaji native }
  description(asHtml: false)
  seasonYear
  startDate { year }
  episodes
  meanScore
  coverImage { large }
`;

function stripHtml(text?: string | null) {
  if (!text) return "";
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeAnime(m: Record<string, any>): AnimeItem | null {
  if (!m?.idMal) return null;
  const year = m.seasonYear || m.startDate?.year;
  return {
    id: Number(m.idMal),
    mediaType: "anime",
    title: m.title?.english || m.title?.romaji || "Untitled Anime",
    originalTitle: m.title?.romaji || m.title?.native || undefined,
    date: year ? `${year}-01-01` : "",
    overview: stripHtml(m.description),
    posterUrl: m.coverImage?.large || null,
    voteAverage: typeof m.meanScore === "number" ? m.meanScore / 10 : undefined,
    episodes: m.episodes ?? null
  };
}

async function queryAniList(query: string, variables: Record<string, any>) {
  const res = await fetch(ANILIST_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables })
  });
  if (!res.ok) throw new Error(`Anime catalog returned ${res.status}.`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message || "Anime query failed.");
  return json.data;
}

export async function discoverAnime(
  category: AnimeCategory,
  page = 1
): Promise<{ results: AnimeItem[]; page: number; totalPages: number; totalResults: number }> {
  const sortMap: Record<AnimeCategory, string> = {
    trending: "TRENDING_DESC",
    popular: "POPULARITY_DESC",
    top_rated: "SCORE_DESC",
    airing: "POPULARITY_DESC",
    upcoming: "POPULARITY_DESC"
  };

  const statusFilter =
    category === "airing"
      ? ", status: RELEASING"
      : category === "upcoming"
      ? ", status: NOT_YET_RELEASED"
      : "";

  const gql = `
    query ($page: Int, $sort: [MediaSort]) {
      Page(page: $page, perPage: 20) {
        pageInfo { currentPage lastPage total }
        media(type: ANIME, isAdult: false, sort: $sort${statusFilter}) {
          ${MEDIA_FIELDS}
        }
      }
    }
  `;

  const data = await queryAniList(gql, { page, sort: [sortMap[category]] });
  const pageData = data.Page;
  const results = (pageData.media ?? [])
    .map(normalizeAnime)
    .filter((item: AnimeItem | null): item is AnimeItem => item !== null);

  return {
    results,
    page: pageData.pageInfo?.currentPage || page,
    totalPages: Math.min(500, pageData.pageInfo?.lastPage || 1),
    totalResults: pageData.pageInfo?.total || results.length
  };
}

export async function searchAnime(query: string): Promise<{ results: AnimeItem[]; total: number }> {
  const q = query.trim();
  if (q.length < 2) throw new Error("Enter at least 2 characters.");

  const gql = `
    query ($search: String) {
      Page(page: 1, perPage: 24) {
        pageInfo { total }
        media(type: ANIME, isAdult: false, search: $search, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
          ${MEDIA_FIELDS}
        }
      }
    }
  `;

  const data = await queryAniList(gql, { search: q });
  const results = (data.Page?.media ?? [])
    .map(normalizeAnime)
    .filter((item: AnimeItem | null): item is AnimeItem => item !== null);

  return { results, total: data.Page?.pageInfo?.total || results.length };
}

export async function verifyAnime(malId: number): Promise<AnimeItem | null> {
  const gql = `
    query ($idMal: Int) {
      Media(idMal: $idMal, type: ANIME) {
        ${MEDIA_FIELDS}
      }
    }
  `;
  const data = await queryAniList(gql, { idMal: malId });
  return normalizeAnime(data.Media);
}

export async function discoverAnimeGenre(
  genre: string,
  page = 1
): Promise<{ results: AnimeItem[]; page: number; totalPages: number; totalResults: number }> {
  const gql = `
    query ($page: Int, $genre: String) {
      Page(page: $page, perPage: 20) {
        pageInfo { currentPage lastPage total }
        media(type: ANIME, isAdult: false, genre: $genre, sort: [POPULARITY_DESC]) {
          ${MEDIA_FIELDS}
        }
      }
    }
  `;
  const data = await queryAniList(gql, { page, genre });
  const pageData = data.Page;
  const results = (pageData.media ?? [])
    .map(normalizeAnime)
    .filter((item: AnimeItem | null): item is AnimeItem => item !== null);
  return {
    results,
    page: pageData.pageInfo?.currentPage || page,
    totalPages: Math.min(500, pageData.pageInfo?.lastPage || 1),
    totalResults: pageData.pageInfo?.total || results.length
  };
}
