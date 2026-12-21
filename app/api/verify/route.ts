import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const type = req.nextUrl.searchParams.get("type");
  if (!id || !/^\d+$/.test(id) || !["movie", "tv"].includes(type || "")) {
    return NextResponse.json({ error: "A valid TMDB ID and media type are required." }, { status: 400 });
  }
  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) return NextResponse.json({ error: "TMDB is not configured. Add TMDB_READ_ACCESS_TOKEN to .env.local." }, { status: 503 });
  try {
    const response = await fetch(`https://api.themoviedb.org/3/${type}/${id}?language=en-US`, {
      headers: { Authorization: `Bearer ${token}`, accept: "application/json" }, cache: "no-store"
    });
    if (response.status === 404) return NextResponse.json({ error: "TMDB could not verify this result." }, { status: 404 });
    if (!response.ok) return NextResponse.json({ error: `TMDB verification failed (${response.status}).` }, { status: response.status });
    const d = await response.json();
    return NextResponse.json({
      id: d.id, mediaType: type, title: type === "movie" ? d.title : d.name,
      originalTitle: type === "movie" ? d.original_title : d.original_name,
      date: d.release_date || d.first_air_date || "", overview: d.overview || "",
      posterPath: d.poster_path, backdropPath: d.backdrop_path,
      status: d.status, runtime: d.runtime, numberOfSeasons: d.number_of_seasons
    });
  } catch {
    return NextResponse.json({ error: "Could not verify the result with TMDB." }, { status: 502 });
  }
}
