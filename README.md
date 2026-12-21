# TMDB ID Finder

A Next.js web app that searches TMDB, ranks candidate titles, lets the user choose the correct movie/TV result, verifies the selected record against its detail endpoint, extracts its official TMDB ID, and generates a configurable watch URL.

## Requirements

- Node.js 20.9+
- A TMDB API Read Access Token

## Setup

1. Create a TMDB account and request API access from your account settings: https://www.themoviedb.org/settings/api
2. Copy `.env.example` to `.env.local`.
3. Put your TMDB **API Read Access Token** in `TMDB_READ_ACCESS_TOKEN`.
4. Set `NEXT_PUBLIC_WATCH_BASE_URL` to your eventual watch-page base URL (the UI also allows editing it).
5. Install and run:

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## How it works

- `/api/search?q=...` uses TMDB multi-search and returns movie/TV results.
- The UI ranks results by title similarity, but does not silently assume that the top result is correct.
- The user chooses a candidate.
- `/api/verify?id=...&type=movie|tv` fetches the official details endpoint and confirms the ID.
- The UI displays the verified ID and generates `/watch/movie/{id}` or `/watch/tv/{id}` using the configured base URL.

## Security

The TMDB token is read only by server-side API routes. Never add it to a `NEXT_PUBLIC_` variable or commit `.env.local`.

## Important

This app identifies metadata and generates your own URL. It does not provide video files or streaming sources. Your `/watch/...` page needs a separately authorized video provider or licensed hosting integration.

TMDB attribution notice required by TMDB:
"This product uses the TMDB API but is not endorsed or certified by TMDB."

Review TMDB terms, attribution requirements, and commercial-use rules before public/commercial deployment:
- https://developer.themoviedb.org/docs/getting-started
- https://developer.themoviedb.org/docs/faq
