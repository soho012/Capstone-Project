export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  const query = req.query.query;
  if (!query || query.trim() === "") {
    return res.status(400).json({ error: "query is required" });
  }

  try {
    const tmdbRes = await fetch(
      `https://api.themoviedb.org/3/search/movie?api_key=${process.env.TMDB_API_KEY}&query=${encodeURIComponent(
        query
      )}`
    );

    if (!tmdbRes.ok) {
      console.error("TMDB /search error status:", tmdbRes.status);
      return res
        .status(502)
        .json({ error: "Failed to fetch movie search results" });
    }

    const tmdbData = await tmdbRes.json();

    const results = (tmdbData.results || []).map((movie) => ({
      id: movie.id,
      title: movie.title,
      overview: movie.overview,
      release_date: movie.release_date,
      poster_path: movie.poster_path,
      vote_average: movie.vote_average,
      vote_count: movie.vote_count,
      popularity: movie.popularity,
      genre_ids: movie.genre_ids,
    }));

    return res.status(200).json({ results });
  } catch (err) {
    console.error("search error", err);
    return res.status(500).json({ error: "Server error" });
  }
}
