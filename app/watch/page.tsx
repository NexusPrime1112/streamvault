"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { verifyTmdb } from "@/lib/tmdb-client";

function PlayerFrame() {
  const params = useSearchParams();
  const type = params.get("t");
  const id = params.get("i");

  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [totalSeasons, setTotalSeasons] = useState(1);
  const [title, setTitle] = useState("");

  const isValid = (type === "movie" || type === "tv") && !!id && /^\d+$/.test(id);

  // Block any script-triggered popup windows on the host page
  useEffect(() => {
    const originalOpen = window.open;
    window.open = () => null;
    return () => {
      window.open = originalOpen;
    };
  }, []);

  useEffect(() => {
    if (!isValid || type !== "tv" || !id) return;
    let active = true;
    verifyTmdb(Number(id), "tv")
      .then((d) => {
        if (!active) return;
        setTitle(d.title || "");
        if (d.numberOfSeasons && d.numberOfSeasons > 0) {
          setTotalSeasons(d.numberOfSeasons);
        }
      })
      .catch(() => {});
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
      : `https://vidly.pro/movie/${id}`;

  return (
    <div className="playerWrap">
      {type === "tv" && (
        <div className="tvBar">
          <span className="tvBarTitle">{title || "Series"}</span>
          <div className="tvControls">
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
            <label>
              Episode
              <input
                type="number"
                min={1}
                max={200}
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
        sandbox="allow-scripts allow-same-origin allow-forms allow-presentation allow-encrypted-media"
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
