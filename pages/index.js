import { useState, useEffect } from "react";

/**
 * Safely format a timestamp coming back from history.
 * Returns a nice "MM/DD/YYYY, HH:MM:SS" string or "" if not valid.
 */
function formatWhen(dateLike) {
  // already a Date object?
  if (dateLike instanceof Date) {
    return dateLike.toLocaleString();
  }

  // string from DB / JSON?
  if (typeof dateLike === "string") {
    const d = new Date(dateLike);
    if (!isNaN(d.getTime())) {
      return d.toLocaleString();
    }
  }

  // fallback
  return "";
}

/**
 * Generate / retrieve a stable anonymous userId per browser.
 * This acts like lightweight auth so we can personalize.
 */
function getOrCreateUserId() {
  if (typeof window === "undefined") return null;

  let existing = localStorage.getItem("watchnext_userId");
  if (existing) return existing;

  const newId = crypto.randomUUID();
  localStorage.setItem("watchnext_userId", newId);
  return newId;
}

/**
 * Pick the next recommendation from a list, skipping anything we've already shown.
 * If all options are used, return null.
 */
function pickNextRec({ options, alreadyShownIds }) {
  for (const movie of options) {
    if (!alreadyShownIds.includes(movie.id)) {
      return movie;
    }
  }
  return null;
}

/**
 * Very simple "fake brain" that looks at the user's pickedMovies
 * and builds a list of candidate recs.
 *
 * Later you'll replace this with real TMDB logic in /api/recommend.
 */
function buildCandidateRecsFromSeeds(pickedMovies) {
  const seedsLower = pickedMovies.map(m => m.title.toLowerCase());

  const pool = [];

  // Thriller / crime taste
  if (
    seedsLower.some(t => t.includes("prisoners") || t.includes("gone girl") || t.includes("seven") || t.includes("se7en"))
  ) {
    pool.push({
      id: "rec-zodiac",
      title: "Zodiac (2007)",
      overview:
        "As a serial killer terrifies San Francisco, a cartoonist becomes obsessed with the case.",
      runtime: 157,
      rating: 7.7,
    });
    pool.push({
      id: "rec-nightcrawler",
      title: "Nightcrawler (2014)",
      overview:
        "A drifter breaks into the world of crime journalism in Los Angeles and crosses every line.",
      runtime: 117,
      rating: 7.8,
    });
    pool.push({
      id: "rec-prisoners",
      title: "Prisoners (2013)",
      overview:
        "When his daughter and her friend go missing, a desperate father takes matters into his own hands.",
      runtime: 153,
      rating: 8.1,
    });
  }

  // Sci-fi / space / emotion
  if (
    seedsLower.some(t => t.includes("interstellar") || t.includes("arrival") || t.includes("contact"))
  ) {
    pool.push({
      id: "rec-arrival",
      title: "Arrival (2016)",
      overview:
        "A linguist is recruited to communicate with extraterrestrials before global war breaks out.",
      runtime: 116,
      rating: 7.9,
    });
    pool.push({
      id: "rec-blade2049",
      title: "Blade Runner 2049 (2017)",
      overview:
        "A young blade runner unearths a long-buried secret that could plunge society into chaos.",
      runtime: 164,
      rating: 8.0,
    });
  }

  // Gritty crime / masked vigilante
  if (
    seedsLower.some(t => t.includes("dark knight") || t.includes("heat"))
  ) {
    pool.push({
      id: "rec-heat",
      title: "Heat (1995)",
      overview:
        "A master thief and an obsessive detective are locked in a high-stakes battle in LA.",
      runtime: 170,
      rating: 8.3,
    });
    pool.push({
      id: "rec-darkknight",
      title: "The Dark Knight (2008)",
      overview:
        "Batman faces the Joker, a criminal mastermind testing the limits of Gotham's moral code.",
      runtime: 152,
      rating: 9.0,
    });
  }

  // Add a fallback if nothing matched
  if (pool.length === 0) {
    pool.push({
      id: "rec-fallback",
      title: "Prisoners (2013)",
      overview:
        "When his daughter and her friend go missing, a desperate father takes matters into his own hands.",
      runtime: 153,
      rating: 8.1,
    });
  }

  return pool;
}

export default function HomePage() {
  // ---------------- STATE ----------------
  const [query, setQuery] = useState("");
  const [pickedMovies, setPickedMovies] = useState([]);
  const [recommendation, setRecommendation] = useState(null);
  const [alreadyShown, setAlreadyShown] = useState([]);

  // persistent anonymous identity
  const [userId, setUserId] = useState(null);

  // recommendation history loaded from DB
  const [historyItems, setHistoryItems] = useState([]);

  // ---------------- EFFECT: INIT USER ID ----------------
  useEffect(() => {
    const id = getOrCreateUserId();
    setUserId(id);
  }, []);

  // ---------------- HELPERS ----------------

  function handleAddMovie(movieTitle) {
    if (!movieTitle.trim()) return;
    if (pickedMovies.length >= 5) return; // cap at 5

    const newMovie = {
      id: crypto.randomUUID(), // placeholder local ID for now
      title: movieTitle.trim(),
    };

    setPickedMovies([...pickedMovies, newMovie]);
    setQuery("");
  }

  function handleRemovePicked(id) {
    setPickedMovies(pickedMovies.filter((m) => m.id !== id));
  }

  // write a row into MongoDB history via /api/history
  async function saveHistory({ rec, skipped = false }) {
    if (!userId) return; // not ready yet

    const seeds = pickedMovies.map((m) => m.id);

    try {
      await fetch("/api/history", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId,
          seeds,
          recommendedId: rec.id,
          recommendedTitle: rec.title,
          skipped,
        }),
      });
    } catch (err) {
      console.error("Failed to save history:", err);
    }
  }

  // load the user's recent picks from /api/history
  async function loadHistory() {
    if (!userId) return;

    try {
      const res = await fetch(`/api/history?user=${userId}`);

      if (!res.ok) {
        console.error("Failed to load history, status:", res.status);
        return;
      }

      let data;
      try {
        data = await res.json();
      } catch (e) {
        console.error("Response was not valid JSON");
        return;
      }

      if (data && Array.isArray(data.history)) {
        setHistoryItems(data.history);
      }
    } catch (err) {
      console.error("Failed to load history (network):", err);
    }
  }

  // once we know userId, pull their history
  useEffect(() => {
    if (userId) {
      loadHistory();
    }
  }, [userId]);

async function handleGetRecommendation() {
  // collect the real TMDB IDs from pickedMovies
  const seedIds = pickedMovies.map(m => m.id); // <-- Make sure pickedMovies stores TMDB IDs, not randomUUIDs

  const resp = await fetch("/api/recommend", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      seeds: seedIds,
      alreadyShown: [], // first time, nothing shown yet
    }),
  });

  const data = await resp.json();

  if (!data.recommendation) {
    // no rec found
    return;
  }

  const rec = data.recommendation;

  setRecommendation(rec);
  setAlreadyShown([rec.id]);

  // save to history
  saveHistory({ rec, skipped: false });
  setTimeout(loadHistory, 300);
}

async function handleShowAnother() {
  const seedIds = pickedMovies.map(m => m.id);

  const resp = await fetch("/api/next", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      seeds: seedIds,
      alreadyShown, // pass everything we've already recommended
    }),
  });

  const data = await resp.json();

  if (!data.recommendation) {
    return;
  }

  const rec = data.recommendation;

  setRecommendation(rec);
  setAlreadyShown([...alreadyShown, rec.id]);

  saveHistory({ rec, skipped: false });
  setTimeout(loadHistory, 300);
}


  // ---------------- RENDER ----------------
  return (
    <main className="AppShell">
      {/* Welcome / personalization section */}
      {userId && (
        <section className="Card">
          <div className="RecMetaLabel">Welcome back</div>

          <div
            style={{
              fontSize: "0.9rem",
              color: "#fff",
              fontWeight: 500,
              marginBottom: "0.5rem",
            }}
          >
            Your WatchNext ID:
            <span style={{ color: "#888", fontWeight: 400 }}>
              {" "}
              {userId.slice(0, 8)}...
            </span>
          </div>

          {historyItems.length === 0 ? (
            <div style={{ fontSize: "0.8rem", color: "#777" }}>
              You haven't gotten any picks yet. Add 3 movies you love and we'll
              start building your personal list.
            </div>
          ) : (
            <>
              <div
                style={{
                  fontSize: "0.8rem",
                  color: "#aaa",
                  marginBottom: "0.5rem",
                }}
              >
                Movies we’ve already suggested for you:
              </div>

              <ul style={{ listStyle: "none", marginBottom: "1rem" }}>
                {historyItems.slice(0, 3).map((item) => (
                  <li
                    key={item._id}
                    style={{
                      borderBottom: "1px solid #222",
                      padding: "0.5rem 0",
                      fontSize: "0.85rem",
                      color: "#ccc",
                    }}
                  >
                    <div style={{ fontWeight: 500, color: "#fff" }}>
                      {item.recommendedTitle || "(untitled movie)"}
                    </div>
                    <div style={{ fontSize: "0.7rem", color: "#777" }}>
                      {formatWhen(item.createdAt)}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {/* Input / Picks Card */}
      <section className="Card">
        <label className="InputLabel">Add 3–5 movies you loved</label>

        <div className="InputRow">
          <input
            className="TextInput"
            placeholder="Ex: Inception"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <button
            className="AddBtn"
            onClick={() => handleAddMovie(query)}
            disabled={!query.trim() || pickedMovies.length >= 5}
          >
            Add
          </button>
        </div>

        {/* Selected movie chips */}
        <div className="PickedList">
          {pickedMovies.map((movie) => (
            <div className="Chip" key={movie.id}>
              <span>{movie.title}</span>
              <button
                className="ChipRemoveBtn"
                onClick={() => handleRemovePicked(movie.id)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        {/* Get Recommendation */}
        <button
          className="MainActionBtn"
          disabled={pickedMovies.length < 3}
          onClick={handleGetRecommendation}
        >
          Get Recommendation
        </button>
      </section>

      {/* Recommendation Card */}
      {recommendation && (
        <section className="Card">
          <div className="RecMetaLabel">Your next watch</div>

          <h2 className="RecTitle">{recommendation.title}</h2>

          <p className="RecOverview">{recommendation.overview}</p>

          <div className="RecDetailsRow">
            <div>⭐ {recommendation.rating} / 10</div>
            <div>⏱ {recommendation.runtime} min</div>
          </div>

          <button className="SubActionBtn" onClick={handleShowAnother}>
            Already watched — show another
          </button>
        </section>
      )}

      {/* Recent History Section */}
      <section className="Card">
        <div className="RecMetaLabel">Your recent picks</div>

        {historyItems.length === 0 ? (
          <div style={{ color: "#777", fontSize: "0.8rem" }}>
            You haven't built a watchlist yet.
          </div>
        ) : (
          <ul style={{ listStyle: "none", marginTop: "0.5rem" }}>
            {historyItems.map((item) => (
              <li
                key={item._id}
                style={{
                  borderBottom: "1px solid #222",
                  padding: "0.5rem 0",
                  fontSize: "0.85rem",
                  color: "#ccc",
                }}
              >
                <div style={{ fontWeight: 500, color: "#fff" }}>
                  {item.recommendedTitle || "(untitled movie)"}
                </div>
                <div style={{ fontSize: "0.7rem", color: "#777" }}>
                  from {item.seeds?.length || 0} of your favorites ·{" "}
                  {formatWhen(item.createdAt)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

    </main>
  );
}
