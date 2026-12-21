"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { TmdbItem } from "@/lib/tmdb";
import { BrowseCategory, MediaFilter, discoverTmdb, searchTmdb, verifyTmdb } from "@/lib/tmdb-client";
import { AnimeCategory, AnimeItem, discoverAnime, searchAnime, verifyAnime } from "@/lib/anime-client";

type Result = (Omit<TmdbItem, "mediaType" | "posterPath" | "backdropPath"> | Omit<AnimeItem, "mediaType">) & {
  mediaType: "movie" | "tv" | "anime";
  posterPath?: string | null;
  backdropPath?: string | null;
  posterUrl?: string | null;
  language?: string;
  popularity?: number;
  episodes?: number | null;
};

type TabFilter = MediaFilter | "anime";

const ROWS: { id: BrowseCategory; title: string; animeTitle?: string; ranked?: boolean }[] = [
  { id: "trending", title: "Trending Right Now", ranked: true },
  { id: "popular", title: "Popular", animeTitle: "Popular Anime" },
  { id: "top_rated", title: "Top Rated", animeTitle: "Top Rated Anime" },
  { id: "now_playing", title: "Now Playing & On Air", animeTitle: "Currently Airing" },
  { id: "upcoming", title: "Upcoming", animeTitle: "Upcoming Anime" }
];

const toAnimeCategory = (cat: BrowseCategory): AnimeCategory => (cat === "now_playing" ? "airing" : cat);

const posterSrc = (item: Result, size = "w342") =>
  item.posterUrl ? item.posterUrl : item.posterPath ? `https://image.tmdb.org/t/p/${size}${item.posterPath}` : "";

const year = (date: string) => (date ? date.slice(0, 4) : "—");
const typeBadge = (type: Result["mediaType"]) => (type === "movie" ? "MOVIE" : type === "anime" ? "ANIME" : "TV");
const typeLabel = (type: Result["mediaType"]) => (type === "movie" ? "Movie" : type === "anime" ? "Anime" : "Series");

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function score(query: string, item: Result) {
  const q = norm(query),
    title = norm(item.title),
    original = norm(item.originalTitle || "");
  if (q === title || q === original) return 100;
  if (title.startsWith(q) || original.startsWith(q)) return 92;
  if (title.includes(q) || original.includes(q)) return 86;
  const a = new Set(q.split(" ")),
    b = new Set((title + " " + original).split(" "));
  const overlap = [...a].filter((x) => b.has(x)).length / Math.max(a.size, 1);
  return Math.round(overlap * 75);
}

function HorizontalRow({
  title,
  items,
  ranked,
  selected,
  onSelect,
  onViewAll,
  actionSlot
}: {
  title: string;
  items: Result[];
  ranked?: boolean;
  selected: Result | null;
  onSelect: (item: Result) => void;
  onViewAll?: () => void;
  actionSlot?: React.ReactNode;
}) {
  const railRef = useRef<HTMLDivElement | null>(null);

  function scrollRail(dir: -1 | 1) {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: dir * 560, behavior: "smooth" });
  }

  if (!items.length) return null;

  return (
    <div className="railSection">
      <div className="railHead">
        <div className="railTitleGroup">
          <h3>{title}</h3>
          {actionSlot}
        </div>
        <div className="railRight">
          <div className="railArrows">
            <button type="button" aria-label={`Scroll ${title} left`} onClick={() => scrollRail(-1)}>
              ‹
            </button>
            <button type="button" aria-label={`Scroll ${title} right`} onClick={() => scrollRail(1)}>
              ›
            </button>
          </div>
          {onViewAll && (
            <button type="button" className="viewAllBtn" onClick={onViewAll}>
              View all →
            </button>
          )}
        </div>
      </div>

      <div className={`railTrack ${ranked ? "rankedTrack" : ""}`} ref={railRef}>
        {items.slice(0, ranked ? 10 : 20).map((r, idx) => {
          const isChosen = selected?.id === r.id && selected.mediaType === r.mediaType;
          const imgUrl = posterSrc(r);
          return (
            <div key={`${title}-${r.mediaType}-${r.id}`} className={`railCardWrap ${ranked ? "isRanked" : ""}`}>
              {ranked && <span className="rankNumber">{idx + 1}</span>}
              <div className={`railCard ${isChosen ? "chosen" : ""}`}>
                <button type="button" className="railCardBtn" onClick={() => onSelect(r)}>
                  <div className="railPoster">
                    {imgUrl ? (
                      <img src={imgUrl} alt={r.title} loading="lazy" />
                    ) : (
                      <div className="noPoster">
                        NO
                        <br />
                        POSTER
                      </div>
                    )}
                    <span className="type">{typeBadge(r.mediaType)}</span>
                  </div>
                  <div className="railInfo">
                    <div className="cardTitle">{r.title}</div>
                    <div className="railMeta">
                      {typeof r.voteAverage === "number" && r.voteAverage > 0 && (
                        <span className="railStar">★ {r.voteAverage.toFixed(1)}</span>
                      )}
                      <span>·</span>
                      <span>{year(r.date)}</span>
                      <span>·</span>
                      <span>{typeLabel(r.mediaType)}</span>
                    </div>
                  </div>
                </button>
                <Link
                  className="watchDirectBtn"
                  href={`/watch?t=${r.mediaType}&i=${r.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  ▶ Watch
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<TabFilter>("all");
  const [results, setResults] = useState<Result[]>([]);
  const [selected, setSelected] = useState<Result | null>(null);
  const [verified, setVerified] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  // Browse / Discovery state
  const [browseType, setBrowseType] = useState<TabFilter>("all");
  const [feeds, setFeeds] = useState<Record<BrowseCategory, Result[]>>({
    trending: [],
    popular: [],
    top_rated: [],
    now_playing: [],
    upcoming: []
  });
  const [feedsLoading, setFeedsLoading] = useState(true);

  // Expanded "View all" grid state
  const [expandedCategory, setExpandedCategory] = useState<BrowseCategory | null>(null);
  const [browseItems, setBrowseItems] = useState<Result[]>([]);
  const [browsePage, setBrowsePage] = useState(1);
  const [browseTotalPages, setBrowseTotalPages] = useState(1);
  const [browseTotalResults, setBrowseTotalResults] = useState(0);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseLoadingMore, setBrowseLoadingMore] = useState(false);

  const verifyRef = useRef<HTMLElement | null>(null);

  // Load all horizontal rows on mount / media tab change
  useEffect(() => {
    let active = true;
    async function loadAllRows() {
      setFeedsLoading(true);
      setError("");
      try {
        const responses = await Promise.all(
          ROWS.map(async (row) => {
            const data =
              browseType === "anime"
                ? await discoverAnime(toAnimeCategory(row.id), 1)
                : await discoverTmdb(row.id, browseType, 1);
            return [row.id, data.results || []] as [BrowseCategory, Result[]];
          })
        );
        if (!active) return;
        const nextFeeds = Object.fromEntries(responses) as Record<BrowseCategory, Result[]>;
        setFeeds(nextFeeds);
      } catch (e: any) {
        if (active) setError(e.message || "Could not load catalog.");
      } finally {
        if (active) setFeedsLoading(false);
      }
    }
    loadAllRows();
    return () => {
      active = false;
    };
  }, [browseType]);

  // Build "For You" curated mix
  const forYouItems = useMemo(() => {
    const pool = [...feeds.top_rated.slice(0, 8), ...feeds.popular.slice(0, 8), ...feeds.now_playing.slice(0, 6)];
    const seen = new Set<string>();
    const unique: Result[] = [];
    for (const item of pool) {
      const key = `${item.mediaType}-${item.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(item);
      }
    }
    return unique;
  }, [feeds]);

  async function openViewAll(cat: BrowseCategory) {
    setExpandedCategory(cat);
    setBrowseLoading(true);
    setError("");
    try {
      const data =
        browseType === "anime"
          ? await discoverAnime(toAnimeCategory(cat), 1)
          : await discoverTmdb(cat, browseType, 1);
      setBrowseItems(data.results || []);
      setBrowsePage(data.page || 1);
      setBrowseTotalPages(data.totalPages || 1);
      setBrowseTotalResults(data.totalResults || 0);
    } catch (e: any) {
      setError(e.message || "Could not load category.");
    } finally {
      setBrowseLoading(false);
    }
  }

  // Reload expanded grid if user switches All / Movies / TV shows / Anime while in View All
  useEffect(() => {
    if (expandedCategory) {
      openViewAll(expandedCategory);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browseType]);

  async function loadMoreBrowse() {
    if (!expandedCategory || browseLoadingMore || browsePage >= browseTotalPages) return;
    const nextPage = browsePage + 1;
    setBrowseLoadingMore(true);
    try {
      const data =
        browseType === "anime"
          ? await discoverAnime(toAnimeCategory(expandedCategory), nextPage)
          : await discoverTmdb(expandedCategory, browseType, nextPage);
      setBrowseItems((prev) => {
        const seen = new Set(prev.map((p) => `${p.mediaType}-${p.id}`));
        const next = (data.results || []).filter((item: Result) => !seen.has(`${item.mediaType}-${item.id}`));
        return [...prev, ...next];
      });
      setBrowsePage(data.page || nextPage);
      setBrowseTotalPages(data.totalPages || browseTotalPages);
    } catch (e: any) {
      setError(e.message || "Could not load more results.");
    } finally {
      setBrowseLoadingMore(false);
    }
  }

  function pickForMe() {
    const pool = forYouItems.length ? forYouItems : feeds.trending;
    if (!pool.length) return;
    const randomItem = pool[Math.floor(Math.random() * pool.length)];
    choose(randomItem);
  }

  const sorted = useMemo(
    () =>
      [...results]
        .filter((r) => kind === "all" || r.mediaType === kind)
        .map((r) => ({ ...r, match: score(query, r) }))
        .sort((a, b) => b.match - a.match || (b.popularity || 0) - (a.popularity || 0)),
    [results, query, kind]
  );

  async function search(e?: React.FormEvent, overrideQuery?: string, forceKind?: TabFilter) {
    e?.preventDefault();
    const q = (overrideQuery ?? query).trim();
    if (overrideQuery !== undefined) setQuery(overrideQuery);
    if (q.length < 2) {
      setError("Enter at least 2 characters.");
      return;
    }
    const activeTab = forceKind ?? (browseType === "anime" ? "anime" : kind);
    if (browseType === "anime" && !forceKind) setKind("anime");

    setLoading(true);
    setError("");
    setSelected(null);
    setVerified(null);
    setSearched(true);
    try {
      if (activeTab === "anime") {
        const animeData = await searchAnime(q);
        setResults(animeData.results || []);
        if (!animeData.results?.length) setError("No anime results found. Try another title or spelling.");
      } else {
        const [tmdbData, animeData] = await Promise.all([
          searchTmdb(q),
          searchAnime(q).catch(() => ({ results: [] as AnimeItem[] }))
        ]);
        const combined: Result[] = [...(tmdbData.results || []), ...(animeData.results || [])];
        setResults(combined);
        if (!combined.length) setError("No movie, TV, or anime results found. Try another title or spelling.");
      }
    } catch (e: any) {
      setResults([]);
      setError(e.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  function clearSearch() {
    setQuery("");
    setSearched(false);
    setResults([]);
    setError("");
  }

  async function choose(item: Result) {
    setSelected(item);
    setVerified(null);
    setVerifying(true);
    setError("");
    setTimeout(() => verifyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    try {
      const data =
        item.mediaType === "anime"
          ? await verifyAnime(item.id)
          : await verifyTmdb(item.id, item.mediaType);
      if (data) setVerified({ ...item, ...data });
    } catch (e: any) {
      setError(e.message || "Could not load title details.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <main className="shell">
      <nav className="nav">
        <div className="brand">
          <span className="brandIcon">S</span>
          <span>
            STREAMVAULT<span className="brandDot">.</span>
          </span>
        </div>
        <span className="navTag">
          STREAMING CATALOG <i />
        </span>
      </nav>

      <section className="hero">
        <div className="eyebrow">
          <span className="pulse" /> CURATED CINEMA, SERIES &amp; ANIME
        </div>
        <h1>
          Stream what <em>moves you.</em>
          <br />
          Every title, ready to play.
        </h1>
        <p className="sub">
          Explore trending releases, top-rated series, and anime—or search any title to jump straight into instant
          playback.
        </p>
        <form className="searchBox" onSubmit={(e) => search(e)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, series, or anime..."
            autoFocus
          />
          <button disabled={loading}>{loading ? <span className="spinner" /> : "Search catalog"} <span>↗</span></button>
        </form>
        <div className="searchHint">
          TRY <button onClick={() => search(undefined, "Dune", "all")}>Dune</button>
          <button onClick={() => search(undefined, "The Office", "all")}>The Office</button>
          <button onClick={() => { setKind("anime"); search(undefined, "Naruto", "anime"); }}>Naruto</button>
        </div>
      </section>

      {error && <div className="error">{error}</div>}

      {searched && (
        <section className="resultsSection">
          <div className="sectionHead">
            <div>
              <div className="eyebrow">SEARCH DISCOVERY</div>
              <h2>
                Matching results <span>{sorted.length}</span>
              </h2>
            </div>
            <div className="headActions">
              <button type="button" className="ghostBtn" onClick={clearSearch}>
                ← Back to Browse
              </button>
              <div className="filters">
                <button className={kind === "all" ? "active" : ""} onClick={() => setKind("all")}>
                  All
                </button>
                <button className={kind === "movie" ? "active" : ""} onClick={() => setKind("movie")}>
                  Movies
                </button>
                <button className={kind === "tv" ? "active" : ""} onClick={() => setKind("tv")}>
                  TV shows
                </button>
                <button className={kind === "anime" ? "active" : ""} onClick={() => setKind("anime")}>
                  Anime
                </button>
              </div>
            </div>
          </div>
          <p className="helper">Select a title to view details or start streaming.</p>
          <div className="resultGrid">
            {sorted.map((r) => {
              const imgUrl = posterSrc(r);
              return (
                <button
                  key={`${r.mediaType}-${r.id}`}
                  className={`resultCard ${
                    selected?.id === r.id && selected.mediaType === r.mediaType ? "chosen" : ""
                  }`}
                  onClick={() => choose(r)}
                >
                  <div className="poster">
                    {imgUrl ? <img src={imgUrl} alt="" /> : <div className="noPoster">NO<br />POSTER</div>}
                    <span className="type">{typeBadge(r.mediaType)}</span>
                  </div>
                  <div className="cardInfo">
                    <div className="cardTitle">{r.title}</div>
                    <div className="cardMeta">
                      {year(r.date)} <span>·</span> {typeLabel(r.mediaType)}
                    </div>
                    <div className="matchLine">
                      <span className="matchBar">
                        <i style={{ width: `${Math.max(8, score(query, r))}%` }} />
                      </span>
                      <span>{score(query, r)}% match</span>
                    </div>
                  </div>
                  <span className="cardArrow">↗</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {selected && (
        <section className="verifySection" ref={verifyRef}>
          <div className="verifyCard">
            <div className="verifyPoster">
              {posterSrc(selected) ? (
                <img src={posterSrc(selected)} alt="" />
              ) : (
                <div className="noPoster">NO POSTER</div>
              )}
            </div>
            <div className="verifyInfo">
              <h3>{verified?.title || selected.title}</h3>
              <div className="cardMeta">
                {year(selected.date)} <span>·</span> {typeLabel(selected.mediaType)}{" "}
                <span>·</span> {selected.originalTitle || selected.title}
              </div>
              <p>{verified?.overview || selected.overview || "No synopsis available."}</p>
              <div className="watchActionRow">
                <Link
                  className="watchNowBtn"
                  href={`/watch?t=${selected.mediaType}&i=${selected.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  ▶ Watch Now
                </Link>
              </div>
            </div>
          </div>
          {verifying && (
            <div className="verifyLoading">
              <span className="spinner dark" /> Loading details…
            </div>
          )}
        </section>
      )}

      {!searched && (
        <section className="browseSection">
          <div className="sectionHead">
            <div>
              <div className="eyebrow">DISCOVER &amp; WATCH</div>
              <h2>
                {expandedCategory
                  ? browseType === "anime"
                    ? ROWS.find((r) => r.id === expandedCategory)?.animeTitle ||
                      ROWS.find((r) => r.id === expandedCategory)?.title
                    : ROWS.find((r) => r.id === expandedCategory)?.title
                  : browseType === "anime"
                  ? "Browse Anime"
                  : "Browse Catalog"}
                {expandedCategory && browseTotalResults > 0 && (
                  <span>{browseTotalResults.toLocaleString()}</span>
                )}
              </h2>
            </div>
            <div className="headActions">
              {expandedCategory && (
                <button type="button" className="ghostBtn" onClick={() => setExpandedCategory(null)}>
                  ← All Rows
                </button>
              )}
              <div className="filters">
                <button className={browseType === "all" ? "active" : ""} onClick={() => setBrowseType("all")}>
                  All
                </button>
                <button className={browseType === "movie" ? "active" : ""} onClick={() => setBrowseType("movie")}>
                  Movies
                </button>
                <button className={browseType === "tv" ? "active" : ""} onClick={() => setBrowseType("tv")}>
                  TV shows
                </button>
                <button className={browseType === "anime" ? "active" : ""} onClick={() => setBrowseType("anime")}>
                  Anime
                </button>
              </div>
            </div>
          </div>

          {expandedCategory ? (
            browseLoading ? (
              <div className="verifyLoading">
                <span className="spinner dark" /> Loading full catalog…
              </div>
            ) : (
              <>
                <div className="browseGrid">
                  {browseItems.map((r) => {
                    const imgUrl = posterSrc(r);
                    return (
                      <div
                        key={`${r.mediaType}-${r.id}`}
                        className={`browseCard ${
                          selected?.id === r.id && selected.mediaType === r.mediaType ? "chosen" : ""
                        }`}
                      >
                        <button type="button" className="browseCardBtn" onClick={() => choose(r)}>
                          <div className="browsePoster">
                            {imgUrl ? (
                              <img src={imgUrl} alt={r.title} />
                            ) : (
                              <div className="noPoster">
                                NO
                                <br />
                                POSTER
                              </div>
                            )}
                            <span className="type">{typeBadge(r.mediaType)}</span>
                            {typeof r.voteAverage === "number" && r.voteAverage > 0 && (
                              <span className="rating">★ {r.voteAverage.toFixed(1)}</span>
                            )}
                          </div>
                          <div className="browseInfo">
                            <div className="cardTitle">{r.title}</div>
                            <div className="cardMeta">
                              {year(r.date)} <span>·</span> {typeLabel(r.mediaType)}
                            </div>
                          </div>
                        </button>
                        <Link
                          className="watchDirectBtn"
                          href={`/watch?t=${r.mediaType}&i=${r.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          ▶ Watch
                        </Link>
                      </div>
                    );
                  })}
                </div>

                {browsePage < browseTotalPages && (
                  <div className="loadMoreWrap">
                    <button className="loadMoreBtn" onClick={loadMoreBrowse} disabled={browseLoadingMore}>
                      {browseLoadingMore ? (
                        <>
                          <span className="spinner dark" /> Loading more…
                        </>
                      ) : (
                        `Load more (Page ${browsePage} of ${browseTotalPages})`
                      )}
                    </button>
                  </div>
                )}
              </>
            )
          ) : feedsLoading ? (
            <div className="verifyLoading">
              <span className="spinner dark" /> Loading For You, Trending, Popular &amp; Top Rated feeds…
            </div>
          ) : (
            <div className="railsContainer">
              <HorizontalRow
                title="For You"
                items={forYouItems}
                selected={selected}
                onSelect={choose}
                actionSlot={
                  <button type="button" className="pickForMeBtn" onClick={pickForMe}>
                    ✦ Pick for me
                  </button>
                }
              />

              {ROWS.map((row) => (
                <HorizontalRow
                  key={row.id}
                  title={browseType === "anime" ? row.animeTitle || row.title : row.title}
                  items={feeds[row.id]}
                  ranked={row.ranked}
                  selected={selected}
                  onSelect={choose}
                  onViewAll={() => openViewAll(row.id)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <footer>
        <div className="footerBrand">
          STREAMVAULT<span>.</span>
        </div>
        <p>Curated cinema, television, and anime discovery.</p>
        <div className="tmdbNotice">Metadata powered by TMDB &amp; MyAnimeList.</div>
        <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
          THE MOVIE DATABASE ↗
        </a>
      </footer>
    </main>
  );
}
