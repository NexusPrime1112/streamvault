"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

function PlayerFrame() {
  const params = useSearchParams();
  const type = params.get("t");
  const id = params.get("i");

  const isValid = (type === "movie" || type === "tv") && !!id && /^\d+$/.test(id);

  if (!isValid) {
    return (
      <div className="playerFallback">
        <p>Title not found.</p>
      </div>
    );
  }

  return (
    <iframe
      className="fullPlayerFrame"
      src={`https://vidly.pro/${type}/${id}`}
      allowFullScreen
      referrerPolicy="no-referrer"
      title="Stream Player"
    />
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
