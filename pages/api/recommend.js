import {
  buildRecommendationPool,
  pickTopRecommendation,
} from "../../lib/recommendLogic";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { seeds, alreadyShown = [] } = req.body;
    // seeds: [tmdbMovieId, tmdbMovieId, ...]
    // alreadyShown: [tmdbMovieId, tmdbMovieId, ...]

    if (!Array.isArray(seeds) || seeds.length === 0) {
      return res.status(400).json({ error: "seeds array is required" });
    }

    // 1. build rec lists from TMDB for each seed
    const recLists = [];
    for (const movieId of seeds) {
      const tmdbRes = await fetch(
        `https://api.themoviedb.org/3/movie/${movieId}/recommendations?api_key=${process.env.TMDB_API_KEY}`
      );

      if (!tmdbRes.ok) {
        console.error(
          "TMDB /recommendations error for",
          movieId,
          "status:",
          tmdbRes.status
        );
        continue;
      }

      const tmdbData = await tmdbRes.json();

      // normalize / strip down fields
      const cleaned = (tmdbData.results || []).map((m) => ({
        id: m.id,
        title: m.title,
        overview: m.overview,
        vote_average: m.vote_average,
        vote_count: m.vote_count,
        popularity: m.popularity,
        poster_path: m.poster_path,
        genre_ids: m.genre_ids,
        // runtime isn't on this list; we can fetch it separately if we want
      }));

      recLists.push(cleaned);
    }

    // 2. make a merged pool with no duplicates + no seed IDs
    const pool = buildRecommendationPool({
      seedIds: seeds,
      recLists,
    });

    // 3. pick the best from that pool, skipping alreadyShown
    const top = pickTopRecommendation({
      pool,
      alreadyShownIds: alreadyShown,
    });

    if (!top) {
      return res.status(200).json({ recommendation: null });
    }

    // (Optional) fetch runtime details for that top movie
    // TMDB /movie/{id} returns runtime
    let runtime = null;
    try {
      const detailsRes = await fetch(
        `https://api.themoviedb.org/3/movie/${top.id}?api_key=${process.env.TMDB_API_KEY}`
      );
      if (detailsRes.ok) {
        const detailsData = await detailsRes.json();
        runtime = detailsData.runtime || null;
      }
    } catch (e) {
      console.warn("Couldn't fetch runtime for", top.id);
    }

    const payload = {
      id: top.id,
      title: top.title,
      overview: top.overview,
      rating: top.vote_average,
      runtime,
    };

    return res.status(200).json({ recommendation: payload });
  } catch (err) {
    console.error("recommend error", err);
    return res.status(500).json({ error: "Server error" });
  }
}
