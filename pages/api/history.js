import clientPromise from "../../lib/db";

export default async function handler(req, res) {
  const client = await clientPromise;

  // If DB isn't available (for example, MONGODB_URI not set in .env.local),
  // we don't want to crash dev. Just act like there's no data.
  if (!client) {
    if (req.method === "GET") {
      return res.status(200).json({ history: [] });
    }
    if (req.method === "POST") {
      return res.status(201).json({ ok: true, id: null });
    }
    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  const db = client.db("watchnext"); // make sure this matches your DB name
  const collection = db.collection("history");

  if (req.method === "POST") {
    try {
      const {
        userId,
        seeds,
        recommendedId,
        recommendedTitle,
        skipped,
      } = req.body;

      if (!userId || !Array.isArray(seeds) || !recommendedId) {
        return res.status(400).json({ error: "Missing required fields." });
      }

      const doc = {
        userId,
        seeds,
        recommendedId,
        recommendedTitle: recommendedTitle || null,
        skipped: skipped || false,
        createdAt: new Date(),
      };

      const result = await collection.insertOne(doc);

      return res.status(201).json({ ok: true, id: result.insertedId });
    } catch (err) {
      console.error("POST /api/history error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  }

  if (req.method === "GET") {
    try {
      const { user } = req.query;
      if (!user) {
        return res.status(400).json({ error: "user query param required" });
      }

      const recent = await collection
        .find({ userId: user })
        .project({
          userId: 1,
          recommendedId: 1,
          recommendedTitle: 1,
          seeds: 1,
          createdAt: 1,
        })
        .sort({ createdAt: -1 })
        .limit(10)
        .toArray();

      return res.status(200).json({ history: recent });
    } catch (err) {
      console.error("GET /api/history error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  }

  res.setHeader("Allow", ["GET", "POST"]);
  return res.status(405).json({ error: "Method not allowed" });
}
