// lib/recommendLogic.js

export function buildRecommendationPool({ seedIds, recLists }) {
  const poolMap = new Map();

  for (const list of recLists) {
    for (const movie of list) {
      if (seedIds.includes(movie.id)) continue; // don't recommend what they already said they love
      if (!poolMap.has(movie.id)) {
        poolMap.set(movie.id, movie);
      }
    }
  }

  return Array.from(poolMap.values());
}

export function scoreMovie(movie) {
  const rating = movie.vote_average || 0;
  const votes = movie.vote_count || 0;
  const pop = movie.popularity || 0;

  return (
    rating * 10 +
    Math.log10(votes + 1) * 4 +
    pop * 0.01
  );
}

export function pickTopRecommendation({ pool, alreadyShownIds }) {
  const filtered = pool.filter(
    (m) => !alreadyShownIds.includes(m.id)
  );

  if (filtered.length === 0) return null;

  const sorted = [...filtered].sort((a, b) => {
    return scoreMovie(b) - scoreMovie(a);
  });

  return sorted[0];
}
