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

    if (!Array.isArray(seeds) || seeds.length === 0) {
      return res.status(400).json({ error: "seeds array is required" });
    }

    // Get TMDB recs for each seed, same as /api/recommend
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

      const cleaned = (tmdbData.results || []).map((m) => ({
        id: m.id,
        title: m.title,
        overview: m.overview,
        vote_average: m.vote_average,
        vote_count: m.vote_count,
        popularity: m.popularity,
        poster_path: m.poster_path,
        genre_ids: m.genre_ids,
      }));

      recLists.push(cleaned);
    }

    // Build deduped pool
    const pool = buildRecommendationPool({
      seedIds: seeds,
      recLists,
    });

    // Now: pickTopRecommendation, but skip all alreadyShown
    const top = pickTopRecommendation({
      pool,
      alreadyShownIds: alreadyShown,
    });

    if (!top) {
      return res.status(200).json({ recommendation: null });
    }

    // Optional runtime lookup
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
    console.error("next error", err);
    return res.status(500).json({ error: "Server error" });
  }
}
