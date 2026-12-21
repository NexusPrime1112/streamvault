"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Result = {
  id: number;
  mediaType: "movie" | "tv";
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

type BrowseCategory = "trending" | "popular" | "top_rated" | "now_playing" | "upcoming";
type MediaFilter = "all" | "movie" | "tv";

const ROWS: { id: BrowseCategory; title: string; ranked?: boolean }[] = [
  { id: "trending", title: "Trending Right Now", ranked: true },
  { id: "popular", title: "Popular" },
  { id: "top_rated", title: "Top Rated" },
  { id: "now_playing", title: "Now Playing & On Air" },
  { id: "upcoming", title: "Upcoming" }
];

const img = (path: string | null, size = "w342") => (path ? `https://image.tmdb.org/t/p/${size}${path}` : "");
const year = (date: string) => (date ? date.slice(0, 4) : "—");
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
  watchBase,
  selected,
  onSelect,
  onViewAll,
  actionSlot
}: {
  title: string;
  items: Result[];
  ranked?: boolean;
  watchBase: string;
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
          const directUrl = `${watchBase.replace(/\/+$/, "")}/${r.mediaType}/${r.id}`;
          const isChosen = selected?.id === r.id && selected.mediaType === r.mediaType;
          return (
            <div key={`${title}-${r.mediaType}-${r.id}`} className={`railCardWrap ${ranked ? "isRanked" : ""}`}>
              {ranked && <span className="rankNumber">{idx + 1}</span>}
              <div className={`railCard ${isChosen ? "chosen" : ""}`}>
                <button type="button" className="railCardBtn" onClick={() => onSelect(r)}>
                  <div className="railPoster">
                    {r.posterPath ? (
                      <img src={img(r.posterPath, "w342")} alt={r.title} loading="lazy" />
                    ) : (
                      <div className="noPoster">
                        NO
                        <br />
                        POSTER
                      </div>
                    )}
                    <span className="type">{r.mediaType === "movie" ? "MOVIE" : "TV"}</span>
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
                      <span>{r.mediaType === "movie" ? "Movie" : "Series"}</span>
                    </div>
                  </div>
                </button>
                <a
                  className="watchDirectBtn"
                  href={directUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${directUrl} in new tab`}
                >
                  Watch ↗
                </a>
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
  const [kind, setKind] = useState<MediaFilter>("all");
  const [results, setResults] = useState<Result[]>([]);
  const [selected, setSelected] = useState<Result | null>(null);
  const [verified, setVerified] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [watchBase, setWatchBase] = useState(
    process.env.NEXT_PUBLIC_WATCH_BASE_URL || "https://vidly.pro"
  );
  const [copied, setCopied] = useState(false);
  const [idCopied, setIdCopied] = useState(false);

  // Browse / Discovery state
  const [browseType, setBrowseType] = useState<MediaFilter>("all");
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

  // Load all horizontal rows on mount / media type change
  useEffect(() => {
    let active = true;
    async function loadAllRows() {
      setFeedsLoading(true);
      setError("");
      try {
        const responses = await Promise.all(
          ROWS.map((row) =>
            fetch(`/api/discover?category=${row.id}&type=${browseType}&page=1`).then(async (res) => {
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || `Failed to load ${row.title}`);
              return [row.id, data.results || []] as [BrowseCategory, Result[]];
            })
          )
        );
        if (!active) return;
        const nextFeeds = Object.fromEntries(responses) as Record<BrowseCategory, Result[]>;
        setFeeds(nextFeeds);
      } catch (e: any) {
        if (active) setError(e.message || "Could not load TMDB catalog.");
      } finally {
        if (active) setFeedsLoading(false);
      }
    }
    loadAllRows();
    return () => {
      active = false;
    };
  }, [browseType]);

  // Build "For You" curated mix from top_rated, popular, and now_playing without duplicates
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
      const res = await fetch(`/api/discover?category=${cat}&type=${browseType}&page=1`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load category.");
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

  // Reload expanded grid if user toggles All / Movies / TV shows while in View All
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
      const res = await fetch(`/api/discover?category=${expandedCategory}&type=${browseType}&page=${nextPage}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load more results.");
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

  async function search(e?: React.FormEvent, overrideQuery?: string) {
    e?.preventDefault();
    const q = (overrideQuery ?? query).trim();
    if (overrideQuery !== undefined) setQuery(overrideQuery);
    if (q.length < 2) {
      setError("Enter at least 2 characters.");
      return;
    }
    setLoading(true);
    setError("");
    setSelected(null);
    setVerified(null);
    setSearched(true);
    setCopied(false);
    setIdCopied(false);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed.");
      setResults(data.results || []);
      if (!data.results?.length) setError("No movie or TV results found. Try another title or spelling.");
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
    setCopied(false);
    setIdCopied(false);
    setTimeout(() => verifyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    try {
      const res = await fetch(`/api/verify?id=${item.id}&type=${item.mediaType}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not verify this result.");
      setVerified({ ...item, ...data });
    } catch (e: any) {
      setError(e.message || "Verification failed.");
    } finally {
      setVerifying(false);
    }
  }

  const path = verified ? `${watchBase.replace(/\/+$/, "")}/${verified.mediaType}/${verified.id}` : "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(path);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access failed. Select and copy the URL manually.");
    }
  }

  async function copyId() {
    if (!verified) return;
    try {
      await navigator.clipboard.writeText(String(verified.id));
      setIdCopied(true);
      setTimeout(() => setIdCopied(false), 1800);
    } catch {
      setError("Clipboard access failed.");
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
          <span className="pulse" /> CURATED CINEMA &amp; SERIES
        </div>
        <h1>
          Stream what <em>moves you.</em>
          <br />
          Every title, ready to play.
        </h1>
        <p className="sub">
          Explore trending releases, top-rated series, and personalized picks—or search any title to jump straight into
          instant playback.
        </p>
        <form className="searchBox" onSubmit={(e) => search(e)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, series, or classics..."
            autoFocus
          />
          <button disabled={loading}>{loading ? <span className="spinner" /> : "Search catalog"} <span>↗</span></button>
        </form>
        <div className="searchHint">
          TRY <button onClick={() => search(undefined, "Avengers: Doomsday")}>Avengers: Doomsday</button>
          <button onClick={() => search(undefined, "The Office")}>The Office</button>
          <button onClick={() => search(undefined, "Dune")}>Dune</button>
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
              </div>
            </div>
          </div>
          <p className="helper">Ranked by title similarity. Select a result to verify its official TMDB record.</p>
          <div className="resultGrid">
            {sorted.map((r) => (
              <button
                key={`${r.mediaType}-${r.id}`}
                className={`resultCard ${
                  selected?.id === r.id && selected.mediaType === r.mediaType ? "chosen" : ""
                }`}
                onClick={() => choose(r)}
              >
                <div className="poster">
                  {r.posterPath ? <img src={img(r.posterPath)} alt="" /> : <div className="noPoster">NO<br />POSTER</div>}
                  <span className="type">{r.mediaType === "movie" ? "MOVIE" : "TV"}</span>
                </div>
                <div className="cardInfo">
                  <div className="cardTitle">{r.title}</div>
                  <div className="cardMeta">
                    {year(r.date)} <span>·</span> {r.language?.toUpperCase() || "—"}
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
            ))}
          </div>
        </section>
      )}

      {selected && (
        <section className="verifySection" ref={verifyRef}>
          <div className="sectionHead">
            <div>
              <div className="eyebrow">SELECTION REVIEW</div>
              <h2>Verify your match</h2>
            </div>
            <span className="verifiedPill">
              {verified ? "✓ TMDB VERIFIED" : verifying ? "VERIFYING…" : "SELECTED"}
            </span>
          </div>
          <div className="verifyCard">
            <div className="verifyPoster">
              {selected.posterPath ? <img src={img(selected.posterPath)} alt="" /> : <div className="noPoster">NO POSTER</div>}
            </div>
            <div className="verifyInfo">
              <h3>{verified?.title || selected.title}</h3>
              <div className="cardMeta">
                {year(selected.date)} <span>·</span> {selected.mediaType === "movie" ? "Movie" : "TV show"}{" "}
                <span>·</span> {selected.originalTitle || "Original title unavailable"}
              </div>
              <p>{verified?.overview || selected.overview || "No synopsis available."}</p>
              {verified && (
                <div className="idLine">
                  <span>OFFICIAL TMDB ID</span>
                  <strong>{verified.id}</strong>
                  <button onClick={copyId}>{idCopied ? "COPIED ✓" : "COPY ID"}</button>
                </div>
              )}
            </div>
          </div>
          {verified && (
            <div className="urlPanel">
              <div className="urlTop">
                <div>
                  <div className="eyebrow">YOUR GENERATED WATCH URL</div>
                  <p>Open directly in a new tab or copy the URL.</p>
                </div>
                <span className="ready">READY</span>
              </div>
              <label className="baseLabel">
                WATCH BASE URL
                <input value={watchBase} onChange={(e) => setWatchBase(e.target.value)} />
              </label>
              <div className="generated">
                <code>{path}</code>
                <div className="urlActions">
                  <button onClick={copy}>{copied ? "COPIED ✓" : "COPY URL"}</button>
                  <a className="openUrlBtn" href={path} target="_blank" rel="noopener noreferrer">
                    OPEN IN NEW TAB ↗
                  </a>
                </div>
              </div>
              <div className="smallNote">
                This creates your own URL only. Playback requires a separate authorized streaming source connected to your
                watch page.
              </div>
            </div>
          )}
          {verifying && (
            <div className="verifyLoading">
              <span className="spinner dark" /> Checking selected ID against TMDB…
            </div>
          )}
        </section>
      )}

      {!searched && (
        <section className="browseSection">
          <div className="sectionHead">
            <div>
              <div className="eyebrow">DISCOVER & WATCH</div>
              <h2>
                {expandedCategory
                  ? ROWS.find((r) => r.id === expandedCategory)?.title
                  : "Browse TMDB"}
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
                    const directUrl = `${watchBase.replace(/\/+$/, "")}/${r.mediaType}/${r.id}`;
                    return (
                      <div
                        key={`${r.mediaType}-${r.id}`}
                        className={`browseCard ${
                          selected?.id === r.id && selected.mediaType === r.mediaType ? "chosen" : ""
                        }`}
                      >
                        <button type="button" className="browseCardBtn" onClick={() => choose(r)}>
                          <div className="browsePoster">
                            {r.posterPath ? (
                              <img src={img(r.posterPath, "w342")} alt={r.title} />
                            ) : (
                              <div className="noPoster">
                                NO
                                <br />
                                POSTER
                              </div>
                            )}
                            <span className="type">{r.mediaType === "movie" ? "MOVIE" : "TV"}</span>
                            {typeof r.voteAverage === "number" && r.voteAverage > 0 && (
                              <span className="rating">★ {r.voteAverage.toFixed(1)}</span>
                            )}
                          </div>
                          <div className="browseInfo">
                            <div className="cardTitle">{r.title}</div>
                            <div className="cardMeta">
                              {year(r.date)} <span>·</span> {r.language?.toUpperCase() || "—"}
                            </div>
                          </div>
                        </button>
                        <a
                          className="watchDirectBtn"
                          href={directUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Open ${directUrl} in new tab`}
                        >
                          Watch ↗
                        </a>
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
              <span className="spinner dark" /> Loading For You, Trending, Popular & Top Rated feeds from TMDB…
            </div>
          ) : (
            <div className="railsContainer">
              <HorizontalRow
                title="For You"
                items={forYouItems}
                watchBase={watchBase}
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
                  title={row.title}
                  items={feeds[row.id]}
                  ranked={row.ranked}
                  watchBase={watchBase}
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
        <p>Curated cinema and television discovery.</p>
        <div className="tmdbNotice">Metadata powered by TMDB.</div>
        <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
          THE MOVIE DATABASE ↗
        </a>
      </footer>
    </main>
  );
}
