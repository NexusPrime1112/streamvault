"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { verifyTmdb } from "@/lib/tmdb-client";
import { verifyAnime } from "@/lib/anime-client";

function PlayerFrame() {
  const params = useSearchParams();
  const type = params.get("t");
  const id = params.get("i");

  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [totalSeasons, setTotalSeasons] = useState(1);
  const [totalEpisodes, setTotalEpisodes] = useState<number | null>(null);
  const [title, setTitle] = useState("");

  const isValid = (type === "movie" || type === "tv" || type === "anime") && !!id && /^\d+$/.test(id);

  // Guard host page against popups, focus-stealing popunders, and silent top-level redirects
  useEffect(() => {
    const originalOpen = window.open;
    window.open = () => null;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    const handleBlur = () => {
      setTimeout(() => {
        window.focus();
      }, 50);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.open = originalOpen;
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("blur", handleBlur);
    };
  }, []);

  useEffect(() => {
    if (!isValid || !id || type === "movie") return;
    let active = true;

    if (type === "tv") {
      verifyTmdb(Number(id), "tv")
        .then((d) => {
          if (!active) return;
          setTitle(d.title || "");
          if (d.numberOfSeasons && d.numberOfSeasons > 0) {
            setTotalSeasons(d.numberOfSeasons);
          }
        })
        .catch(() => {});
    } else if (type === "anime") {
      verifyAnime(Number(id))
        .then((d) => {
          if (!active || !d) return;
          setTitle(d.title || "");
          setTotalEpisodes(d.episodes ?? null);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [isValid, type, id]);

  if (!isValid) {
    return (
      <div className="playerFallback">
        <p>Title not found.</p>
      </div>
    );
  }

  const embedSrc =
    type === "tv"
      ? `https://vidly.pro/tv/${id}/${season}/${episode}`
      : type === "anime"
      ? `https://vidly.pro/anime/${id}/${episode}`
      : `https://vidly.pro/movie/${id}`;

  return (
    <div className="playerWrap">
      {(type === "tv" || type === "anime") && (
        <div className="tvBar">
          <span className="tvBarTitle">{title || (type === "anime" ? "Anime" : "Series")}</span>
          <div className="tvControls">
            {type === "tv" && (
              <label>
                Season
                <select
                  value={season}
                  onChange={(e) => {
                    setSeason(Number(e.target.value));
                    setEpisode(1);
                  }}
                >
                  {Array.from({ length: totalSeasons }, (_, idx) => idx + 1).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Episode
              <input
                type="number"
                min={1}
                max={totalEpisodes || 2000}
                value={episode}
                onChange={(e) => setEpisode(Math.max(1, Number(e.target.value) || 1))}
              />
            </label>
          </div>
        </div>
      )}
      <iframe
        className="fullPlayerFrame"
        src={embedSrc}
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowFullScreen
        referrerPolicy="no-referrer"
        title="Stream Player"
      />
    </div>
  );
}

export default function WatchPage() {
  return (
    <main className="playerShell">
      <Suspense fallback={<div className="playerFallback">Loading player…</div>}>
        <PlayerFrame />
      </Suspense>
    </main>
  );
}
