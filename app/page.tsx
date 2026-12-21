"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { TmdbItem } from "@/lib/tmdb";
import { discoverTmdb, discoverTmdbGenre, searchTmdb, verifyTmdb } from "@/lib/tmdb-client";
import { AnimeItem, discoverAnime, discoverAnimeGenre, searchAnime, verifyAnime } from "@/lib/anime-client";
import { Banner300x250Ad, NativeBannerAd, SmartlinkBanner } from "@/components/AdSlots";

type Result = (Omit<TmdbItem, "mediaType" | "posterPath" | "backdropPath"> | Omit<AnimeItem, "mediaType">) & {
  mediaType: "movie" | "tv" | "anime";
  posterPath?: string | null;
  backdropPath?: string | null;
  posterUrl?: string | null;
  language?: string;
  popularity?: number;
  episodes?: number | null;
};

type TabFilter = "all" | "movie" | "tv" | "anime";
type NavView = "home" | "categories" | "search";

type RailDef = {
  id: string;
  title: string;
  ranked?: boolean;
  filterScope?: TabFilter[];
  loader: () => Promise<{ results: Result[]; page: number; totalPages: number; totalResults: number }>;
  pageLoader?: (page: number) => Promise<{ results: Result[]; page: number; totalPages: number; totalResults: number }>;
};

const GENRES: { id: string; label: string; color: string; type: "movie" | "tv" | "anime"; genreId?: number; animeGenre?: string }[] = [
  { id: "romance", label: "Romance", color: "linear-gradient(135deg,#8d3b46,#3b151c)", type: "movie", genreId: 10749 },
  { id: "drama", label: "Drama", color: "linear-gradient(135deg,#24585c,#0f2629)", type: "movie", genreId: 18 },
  { id: "action", label: "Action", color: "linear-gradient(135deg,#6f421f,#2b1708)", type: "movie", genreId: 28 },
  { id: "scifi", label: "Sci-Fi", color: "linear-gradient(135deg,#2c3b74,#111730)", type: "movie", genreId: 878 },
  { id: "horror", label: "Horror", color: "linear-gradient(135deg,#5b1b29,#1e080d)", type: "movie", genreId: 27 },
  { id: "comedy", label: "Comedy", color: "linear-gradient(135deg,#5c4c1b,#241d08)", type: "tv", genreId: 35 },
  { id: "crime", label: "Crime & Thriller", color: "linear-gradient(135deg,#353b4a,#13161d)", type: "tv", genreId: 80 },
  { id: "anime-action", label: "Action Anime", color: "linear-gradient(135deg,#4f2c6f,#1d0e2b)", type: "anime", animeGenre: "Action" }
];

const posterSrc = (item: Result, size = "w342") =>
  item.posterUrl ? item.posterUrl : item.posterPath ? `https://image.tmdb.org/t/p/${size}${item.posterPath}` : "";

const backdropSrc = (item: Result, size = "w1280") =>
  item.backdropPath
    ? `https://image.tmdb.org/t/p/${size}${item.backdropPath}`
    : posterSrc(item, "w780");

const year = (date: string) => (date ? date.slice(0, 4) : "—");
const typeLabel = (type: Result["mediaType"]) => (type === "movie" ? "Movie" : type === "anime" ? "Anime" : "Series");

function PosterCard({
  item,
  rank,
  onSelect
}: {
  item: Result;
  rank?: number;
  onSelect: (item: Result) => void;
}) {
  const imgUrl = posterSrc(item);
  return (
    <div className={`sCardWrap ${rank ? "isRanked" : ""}`}>
      {rank !== undefined && <span className="sRankNum">{rank}</span>}
      <button type="button" className="sCard" onClick={() => onSelect(item)}>
        <div className="sPoster">
          {imgUrl ? (
            <img src={imgUrl} alt={item.title} loading="lazy" />
          ) : (
            <div className="sNoPoster">{item.title}</div>
          )}
        </div>
        <div className="sTitle">{item.title}</div>
        <div className="sMeta">
          {typeof item.voteAverage === "number" && item.voteAverage > 0 && (
            <>
              <span className="sStar">★ {item.voteAverage.toFixed(1)}</span>
              <span>·</span>
            </>
          )}
          <span>{year(item.date)}</span>
          <span>·</span>
          <span>{typeLabel(item.mediaType)}</span>
        </div>
      </button>
    </div>
  );
}

function StreamRail({
  title,
  items,
  ranked,
  onSelect,
  onViewAll,
  actionSlot
}: {
  title: string;
  items: Result[];
  ranked?: boolean;
  onSelect: (item: Result) => void;
  onViewAll?: () => void;
  actionSlot?: React.ReactNode;
}) {
  const railRef = useRef<HTMLDivElement | null>(null);

  if (!items.length) return null;

  return (
    <section className="sRailSection">
      <div className="sRailHead">
        <div className="sRailLeft">
          <h2>{title}</h2>
          {actionSlot}
        </div>
        <div className="sRailRight">
          <div className="sArrows">
            <button
              type="button"
              aria-label={`Scroll ${title} left`}
              onClick={() => railRef.current?.scrollBy({ left: -600, behavior: "smooth" })}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label={`Scroll ${title} right`}
              onClick={() => railRef.current?.scrollBy({ left: 600, behavior: "smooth" })}
            >
              ›
            </button>
          </div>
          {onViewAll && (
            <button type="button" className="sViewAll" onClick={onViewAll}>
              View all →
            </button>
          )}
        </div>
      </div>

      <div className={`sRailTrack ${ranked ? "isRankedTrack" : ""}`} ref={railRef}>
        {items.slice(0, ranked ? 10 : 20).map((item, idx) => (
          <PosterCard
            key={`${title}-${item.mediaType}-${item.id}`}
            item={item}
            rank={ranked ? idx + 1 : undefined}
            onSelect={onSelect}
          />
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const [navView, setNavView] = useState<NavView>("home");
  const [activeTab, setActiveTab] = useState<TabFilter>("all");

  // Search state
  const [query, setQuery] = useState("");
  const [searchFilter, setSearchFilter] = useState<TabFilter>("all");
  const [searchResults, setSearchResults] = useState<Result[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Home feeds state
  const [feeds, setFeeds] = useState<Record<string, Result[]>>({});
  const [loadingFeeds, setLoadingFeeds] = useState(true);
  const [error, setError] = useState("");

  // View All / Genre Grid state
  const [gridView, setGridView] = useState<{
    title: string;
    items: Result[];
    page: number;
    totalPages: number;
    loading: boolean;
    loadingMore: boolean;
    loader: (page: number) => Promise<{ results: Result[]; page: number; totalPages: number }>;
  } | null>(null);

  // Detail Modal state
  const [modalItem, setModalItem] = useState<Result | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  const railDefs: RailDef[] = useMemo(() => {
    const scope = activeTab;
    return [
      {
        id: "trending",
        title: "Trending Right Now",
        ranked: true,
        loader: () =>
          scope === "anime"
            ? discoverAnime("trending", 1)
            : discoverTmdb("trending", scope, 1),
        pageLoader: (p) =>
          scope === "anime"
            ? discoverAnime("trending", p)
            : discoverTmdb("trending", scope, p)
      },
      {
        id: "new_movies",
        title: "New Movies",
        filterScope: ["all", "movie"],
        loader: () => discoverTmdb("now_playing", "movie", 1),
        pageLoader: (p) => discoverTmdb("now_playing", "movie", p)
      },
      {
        id: "popular_tv",
        title: "Popular TV Shows",
        filterScope: ["all", "tv"],
        loader: () => discoverTmdb("popular", "tv", 1),
        pageLoader: (p) => discoverTmdb("popular", "tv", p)
      },
      {
        id: "action_movies",
        title: "Blockbuster Action Movies",
        filterScope: ["all", "movie"],
        loader: () => discoverTmdbGenre("movie", 28, 1),
        pageLoader: (p) => discoverTmdbGenre("movie", 28, p)
      },
      {
        id: "top_tv",
        title: "Top Rated TV Shows",
        filterScope: ["all", "tv"],
        loader: () => discoverTmdb("top_rated", "tv", 1),
        pageLoader: (p) => discoverTmdb("top_rated", "tv", p)
      },
      {
        id: "top_movies",
        title: "Top Rated Movies",
        filterScope: ["all", "movie"],
        loader: () => discoverTmdb("top_rated", "movie", 1),
        pageLoader: (p) => discoverTmdb("top_rated", "movie", p)
      },
      {
        id: "top_anime",
        title: "Top Rated Anime",
        filterScope: ["all", "anime"],
        loader: () => discoverAnime("top_rated", 1),
        pageLoader: (p) => discoverAnime("top_rated", p)
      },
      {
        id: "horror",
        title: "Spine-Chilling Horror",
        filterScope: ["all", "movie"],
        loader: () => discoverTmdbGenre("movie", 27, 1),
        pageLoader: (p) => discoverTmdbGenre("movie", 27, p)
      },
      {
        id: "crime_tv",
        title: "Crime & Thriller Series",
        filterScope: ["all", "tv"],
        loader: () => discoverTmdbGenre("tv", 80, 1),
        pageLoader: (p) => discoverTmdbGenre("tv", 80, p)
      },
      {
        id: "scifi",
        title: "Sci-Fi & Fantasy Movies",
        filterScope: ["all", "movie"],
        loader: () => discoverTmdbGenre("movie", 878, 1),
        pageLoader: (p) => discoverTmdbGenre("movie", 878, p)
      },
      {
        id: "action_anime",
        title: "Action Anime",
        filterScope: ["all", "anime"],
        loader: () => discoverAnimeGenre("Action", 1),
        pageLoader: (p) => discoverAnimeGenre("Action", p)
      },
      {
        id: "airing_anime",
        title: "Currently Airing Anime",
        filterScope: ["anime"],
        loader: () => discoverAnime("airing", 1),
        pageLoader: (p) => discoverAnime("airing", p)
      },
      {
        id: "romance",
        title: "Heartwarming Romance",
        filterScope: ["all", "movie"],
        loader: () => discoverTmdbGenre("movie", 10749, 1),
        pageLoader: (p) => discoverTmdbGenre("movie", 10749, p)
      },
      {
        id: "comedy_tv",
        title: "Binge-Worthy Comedy Series",
        filterScope: ["all", "tv"],
        loader: () => discoverTmdbGenre("tv", 35, 1),
        pageLoader: (p) => discoverTmdbGenre("tv", 35, p)
      }
    ];
  }, [activeTab]);

  useEffect(() => {
    let active = true;
    async function loadRails() {
      setLoadingFeeds(true);
      setError("");
      const visibleRails = railDefs.filter((r) => !r.filterScope || r.filterScope.includes(activeTab));
      try {
        const entries = await Promise.all(
          visibleRails.map(async (rail) => {
            try {
              const data = await rail.loader();
              return [rail.id, data.results || []] as [string, Result[]];
            } catch {
              return [rail.id, []] as [string, Result[]];
            }
          })
        );
        if (!active) return;
        setFeeds(Object.fromEntries(entries));
      } catch (e: any) {
        if (active) setError(e.message || "Could not load catalog.");
      } finally {
        if (active) setLoadingFeeds(false);
      }
    }
    loadRails();
    return () => {
      active = false;
    };
  }, [railDefs, activeTab]);

  const forYouItems = useMemo(() => {
    const pool = [
      ...(feeds.top_movies || []).slice(0, 6),
      ...(feeds.popular_tv || []).slice(0, 6),
      ...(feeds.new_movies || []).slice(0, 6),
      ...(feeds.top_anime || []).slice(0, 6)
    ];
    const seen = new Set<string>();
    const unique: Result[] = [];
    for (const item of pool) {
      const k = `${item.mediaType}-${item.id}`;
      if (!seen.has(k)) {
        seen.add(k);
        unique.push(item);
      }
    }
    return unique;
  }, [feeds]);

  const heroItem = useMemo(() => {
    const list = feeds.trending || [];
    return list.find((i) => i.backdropPath) || list[0] || null;
  }, [feeds]);

  async function openDetail(item: Result) {
    setModalItem(item);
    setModalLoading(true);
    try {
      const full =
        item.mediaType === "anime"
          ? await verifyAnime(item.id)
          : await verifyTmdb(item.id, item.mediaType);
      if (full) setModalItem({ ...item, ...full });
    } catch {
      // keep initial item
    } finally {
      setModalLoading(false);
    }
  }

  function pickForMe() {
    const pool = forYouItems.length ? forYouItems : feeds.trending || [];
    if (!pool.length) return;
    openDetail(pool[Math.floor(Math.random() * pool.length)]);
  }

  async function openGrid(
    title: string,
    loader: (page: number) => Promise<{ results: Result[]; page: number; totalPages: number }>
  ) {
    setNavView("home");
    setGridView({ title, items: [], page: 1, totalPages: 1, loading: true, loadingMore: false, loader });
    try {
      const data = await loader(1);
      setGridView({
        title,
        items: data.results || [],
        page: data.page || 1,
        totalPages: data.totalPages || 1,
        loading: false,
        loadingMore: false,
        loader
      });
    } catch (e: any) {
      setError(e.message || "Failed to load titles.");
      setGridView(null);
    }
  }

  async function loadMoreGrid() {
    if (!gridView || gridView.loadingMore || gridView.page >= gridView.totalPages) return;
    const nextPage = gridView.page + 1;
    setGridView({ ...gridView, loadingMore: true });
    try {
      const data = await gridView.loader(nextPage);
      setGridView((prev) => {
        if (!prev) return null;
        const seen = new Set(prev.items.map((i) => `${i.mediaType}-${i.id}`));
        const next = (data.results || []).filter((i) => !seen.has(`${i.mediaType}-${i.id}`));
        return {
          ...prev,
          items: [...prev.items, ...next],
          page: data.page || nextPage,
          totalPages: data.totalPages || prev.totalPages,
          loadingMore: false
        };
      });
    } catch {
      setGridView((prev) => (prev ? { ...prev, loadingMore: false } : null));
    }
  }

  async function runSearch(e?: React.FormEvent, customQuery?: string) {
    e?.preventDefault();
    const q = (customQuery ?? query).trim();
    if (q.length < 2) return;
    setSearching(true);
    setHasSearched(true);
    setError("");
    try {
      const [tmdbRes, animeRes] = await Promise.all([
        searchTmdb(q).catch(() => ({ results: [] as TmdbItem[] })),
        searchAnime(q).catch(() => ({ results: [] as AnimeItem[] }))
      ]);
      const combined: Result[] = [...(tmdbRes.results || []), ...(animeRes.results || [])];
      setSearchResults(combined);
    } catch (e: any) {
      setError(e.message || "Search failed.");
    } finally {
      setSearching(false);
    }
  }

  const filteredSearch = useMemo(
    () => searchResults.filter((r) => searchFilter === "all" || r.mediaType === searchFilter),
    [searchResults, searchFilter]
  );

  return (
    <div className="appRoot">
      {/* Top Bar */}
      <header className="topBar">
        <button
          type="button"
          className="brandBtn"
          onClick={() => {
            setNavView("home");
            setGridView(null);
          }}
        >
          <span className="brandMark">✦</span>
          <span>STREAMVAULT</span>
        </button>

        <div className="topScopePills">
          {(
            [
              ["all", "All"],
              ["movie", "Movies"],
              ["tv", "TV"],
              ["anime", "Anime"]
            ] as [TabFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={activeTab === id && navView === "home" && !gridView ? "active" : ""}
              onClick={() => {
                setActiveTab(id);
                setGridView(null);
                setNavView("home");
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="topSearchBtn"
          aria-label="Search"
          onClick={() => {
            setNavView("search");
            setTimeout(() => searchInputRef.current?.focus(), 60);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 4 4" />
          </svg>
        </button>
      </header>

      {/* SEARCH VIEW */}
      {navView === "search" && (
        <main className="viewContainer searchPage">
          <form className="streamSearchBar" onSubmit={(e) => runSearch(e)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search movies, TV shows, anime..."
              autoFocus
            />
            {query && (
              <button
                type="button"
                className="clearInputBtn"
                onClick={() => {
                  setQuery("");
                  setSearchResults([]);
                  setHasSearched(false);
                }}
              >
                ✕
              </button>
            )}
          </form>

          <div className="filterStrip">
            {(
              [
                ["all", "All"],
                ["movie", "Movies"],
                ["tv", "TV Shows"],
                ["anime", "Anime"]
              ] as [TabFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={searchFilter === id ? "active" : ""}
                onClick={() => setSearchFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {searching ? (
            <div className="centerLoader">
              <span className="sSpinner" /> Searching catalog…
            </div>
          ) : hasSearched ? (
            <>
              <h2 className="resultsTitle">Results for &ldquo;{query}&rdquo;</h2>
              {filteredSearch.length ? (
                <div className="posterGrid">
                  {filteredSearch.map((item) => (
                    <PosterCard key={`s-${item.mediaType}-${item.id}`} item={item} onSelect={openDetail} />
                  ))}
                </div>
              ) : (
                <p className="emptyMsg">No matching titles found. Try another search.</p>
              )}
            </>
          ) : (
            <div className="searchEmpty">
              <p>Try searching for:</p>
              <div className="quickTryRow">
                {["Dune", "The Office", "Naruto", "Avengers", "Breaking Bad"].map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setQuery(term);
                      runSearch(undefined, term);
                    }}
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>
      )}

      {/* CATEGORIES / GENRES VIEW */}
      {navView === "categories" && (
        <main className="viewContainer">
          <h1 className="pageTitle">Categories &amp; Genres</h1>
          <div className="genreGrid">
            {GENRES.map((g) => (
              <button
                key={g.id}
                type="button"
                className="genreTile"
                style={{ background: g.color }}
                onClick={() =>
                  openGrid(g.label, (p) =>
                    g.type === "anime"
                      ? discoverAnimeGenre(g.animeGenre || "Action", p)
                      : discoverTmdbGenre(g.type, g.genreId || 28, p)
                  )
                }
              >
                <span>{g.label}</span>
              </button>
            ))}
          </div>
        </main>
      )}

      {/* HOME / EXPANDED GRID VIEW */}
      {navView === "home" && (
        <main>
          {gridView ? (
            <div className="viewContainer">
              <div className="gridHead">
                <button type="button" className="backPill" onClick={() => setGridView(null)}>
                  ← Back
                </button>
                <h1>{gridView.title}</h1>
              </div>
              {gridView.loading ? (
                <div className="centerLoader">
                  <span className="sSpinner" /> Loading titles…
                </div>
              ) : (
                <>
                  <div className="posterGrid">
                    {gridView.items.map((item) => (
                      <PosterCard key={`g-${item.mediaType}-${item.id}`} item={item} onSelect={openDetail} />
                    ))}
                  </div>
                  {gridView.page < gridView.totalPages && (
                    <div className="loadMoreRow">
                      <button
                        type="button"
                        className="loadMorePill"
                        onClick={loadMoreGrid}
                        disabled={gridView.loadingMore}
                      >
                        {gridView.loadingMore ? "Loading…" : "Load more"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <>
              {/* Full-Bleed Hero Banner */}
              {heroItem && (
                <section className="heroBanner">
                  <img className="heroBg" src={backdropSrc(heroItem)} alt={heroItem.title} />
                  <div className="heroScrim" />
                  <div className="heroContent">
                    <h1 className="heroTitle">{heroItem.title}</h1>
                    <div className="heroMeta">
                      {typeof heroItem.voteAverage === "number" && heroItem.voteAverage > 0 && (
                        <>
                          <span className="sStar">★ {heroItem.voteAverage.toFixed(1)}</span>
                          <span>·</span>
                        </>
                      )}
                      <span>{year(heroItem.date)}</span>
                      <span>·</span>
                      <span>{typeLabel(heroItem.mediaType)}</span>
                    </div>
                    <p className="heroOverview">{heroItem.overview || "Featured on StreamVault."}</p>
                    <div className="heroButtons">
                      <Link
                        className="heroPlayBtn"
                        href={`/watch?t=${heroItem.mediaType}&i=${heroItem.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Play ${heroItem.title}`}
                      >
                        ▶
                      </Link>
                      <button type="button" className="heroMoreBtn" onClick={() => openDetail(heroItem)}>
                        ⓘ See More
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {error && <div className="streamError">{error}</div>}

              {loadingFeeds ? (
                <div className="centerLoader">
                  <span className="sSpinner" /> Loading catalog…
                </div>
              ) : (
                <div className="railsWrap">
                  <StreamRail
                    title="For You"
                    items={forYouItems}
                    onSelect={openDetail}
                    actionSlot={
                      <button type="button" className="pickPill" onClick={pickForMe}>
                        ✦ Pick for me
                      </button>
                    }
                  />

                  {railDefs
                    .filter((r) => !r.filterScope || r.filterScope.includes(activeTab))
                    .map((rail, idx) => (
                      <div key={rail.id}>
                        <StreamRail
                          title={rail.title}
                          items={feeds[rail.id] || []}
                          ranked={rail.ranked}
                          onSelect={openDetail}
                          onViewAll={rail.pageLoader ? () => openGrid(rail.title, rail.pageLoader!) : undefined}
                        />
                        {idx === 1 && <NativeBannerAd />}
                        {idx === 3 && (
                          <section className="sRailSection">
                            <div className="sRailHead">
                              <div className="sRailLeft">
                                <h2>Popular Genres</h2>
                              </div>
                              <div className="sRailRight">
                                <button
                                  type="button"
                                  className="sViewAll"
                                  onClick={() => setNavView("categories")}
                                >
                                  View all →
                                </button>
                              </div>
                            </div>
                            <div className="sRailTrack">
                              {GENRES.map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  className="genreCard"
                                  style={{ background: g.color }}
                                  onClick={() =>
                                    openGrid(g.label, (p) =>
                                      g.type === "anime"
                                        ? discoverAnimeGenre(g.animeGenre || "Action", p)
                                        : discoverTmdbGenre(g.type, g.genreId || 28, p)
                                    )
                                  }
                                >
                                  <span>{g.label}</span>
                                </button>
                              ))}
                            </div>
                          </section>
                        )}
                        {idx === 6 && <Banner300x250Ad />}
                      </div>
                    ))}
                  <SmartlinkBanner />
                </div>
              )}
            </>
          )}
        </main>
      )}

      {/* Detail Modal */}
      {modalItem && (
        <div className="modalBackdrop" onClick={() => setModalItem(null)}>
          <div className="modalCard" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modalClose" aria-label="Close" onClick={() => setModalItem(null)}>
              ✕
            </button>
            <div className="modalHero">
              {backdropSrc(modalItem, "w780") && (
                <img src={backdropSrc(modalItem, "w780")} alt={modalItem.title} />
              )}
              <div className="modalHeroScrim" />
            </div>
            <div className="modalBody">
              <div className="modalPoster">
                {posterSrc(modalItem) ? (
                  <img src={posterSrc(modalItem)} alt={modalItem.title} />
                ) : (
                  <div className="sNoPoster">{modalItem.title}</div>
                )}
              </div>
              <div className="modalInfo">
                <h2>{modalItem.title}</h2>
                <div className="sMeta">
                  {typeof modalItem.voteAverage === "number" && modalItem.voteAverage > 0 && (
                    <>
                      <span className="sStar">★ {modalItem.voteAverage.toFixed(1)}</span>
                      <span>·</span>
                    </>
                  )}
                  <span>{year(modalItem.date)}</span>
                  <span>·</span>
                  <span>{typeLabel(modalItem.mediaType)}</span>
                  {modalItem.originalTitle && modalItem.originalTitle !== modalItem.title && (
                    <>
                      <span>·</span>
                      <span>{modalItem.originalTitle}</span>
                    </>
                  )}
                </div>
                <p className="modalOverview">
                  {modalLoading && !modalItem.overview
                    ? "Loading synopsis…"
                    : modalItem.overview || "No synopsis available."}
                </p>
                <div className="modalActions">
                  <Link
                    className="modalPlayBtn"
                    href={`/watch?t=${modalItem.mediaType}&i=${modalItem.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    ▶ Play Now
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Glassmorphic Bottom Nav */}
      <nav className="bottomDock" aria-label="Primary Navigation">
        <div className="dockPill">
          <button
            type="button"
            className={navView === "home" ? "active" : ""}
            onClick={() => {
              setNavView("home");
              setGridView(null);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
            </svg>
            <span>Home</span>
          </button>
          <button
            type="button"
            className={navView === "categories" ? "active" : ""}
            onClick={() => setNavView("categories")}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="3" width="8" height="8" rx="2" />
              <rect x="13" y="3" width="8" height="8" rx="2" />
              <rect x="3" y="13" width="8" height="8" rx="2" />
              <rect x="13" y="13" width="8" height="8" rx="2" />
            </svg>
            <span>Categories</span>
          </button>
          <button
            type="button"
            className={navView === "search" ? "active" : ""}
            onClick={() => {
              setNavView("search");
              setTimeout(() => searchInputRef.current?.focus(), 60);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m16 16 4 4" />
            </svg>
            <span>Search</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
