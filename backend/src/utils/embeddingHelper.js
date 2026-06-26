/**
 * embeddingHelper.js — Embedding generation and cosine similarity.
 *
 * Priority order for embeddings:
 *   1. Cloudflare Workers AI (CLOUDFLARE_AI_TOKEN + CLOUDFLARE_ACCOUNT_ID set) — free tier available.
 *   2. OpenAI text-embedding-3-small (OPENAI_API_KEY set) — 1536 dims.
 *   3. null — callers must fall back to LIKE search.
 *
 * Anthropic does not expose a public embeddings API.
 * Cloudflare bge-small-en-v1.5 produces 768-dim vectors — smaller but free.
 */

const OPENAI_EMBEDDING_DIMENSIONS = 1536;
const CLOUDFLARE_EMBEDDING_DIMENSIONS = 768;
const MAX_SEARCH_RESULTS = 5;
const OPENAI_EMBEDDINGS_URL = 'https://api.openai.com/v1/embeddings';
const OPENAI_EMBEDDING_MODEL = 'text-embedding-3-small';
const CLOUDFLARE_EMBEDDING_MODEL = '@cf/baai/bge-small-en-v1.5';

// Re-export the canonical dimension so callers don't hardcode it
const EMBEDDING_DIMENSIONS = OPENAI_EMBEDDING_DIMENSIONS;

// ─── Cloudflare embeddings ────────────────────────────────────────────────────

/**
 * Calls Cloudflare Workers AI embeddings endpoint.
 * Returns a 768-dim float array or null on failure.
 *
 * @param {string} text
 * @returns {Promise<number[]|null>}
 */
const generateEmbeddingCloudflare = async (text) => {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_AI_TOKEN;
  if (!accountId || !token) return null;
  if (!text || typeof text !== 'string') return null;

  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CLOUDFLARE_EMBEDDING_MODEL}`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text: text.slice(0, 8192) }),
    });

    if (!response.ok) {
      console.warn(`embeddingHelper: Cloudflare API returned ${response.status}`);
      return null;
    }

    const json = await response.json();
    return json?.result?.data?.[0] || null;
  } catch (err) {
    console.warn('embeddingHelper.generateEmbeddingCloudflare failed:', err.message);
    return null;
  }
};

// ─── OpenAI embeddings ────────────────────────────────────────────────────────

/**
 * Calls OpenAI embeddings API for the given text.
 * @param {string} text
 * @returns {Promise<number[]|null>} float array or null if no key / API error
 */
const generateEmbeddingOpenAi = async (text) => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  if (!text || typeof text !== 'string') return null;

  try {
    const response = await fetch(OPENAI_EMBEDDINGS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ input: text.slice(0, 8192), model: OPENAI_EMBEDDING_MODEL }),
    });

    if (!response.ok) {
      console.warn(`embeddingHelper: OpenAI API returned ${response.status}`);
      return null;
    }

    const json = await response.json();
    return json?.data?.[0]?.embedding || null;
  } catch (err) {
    console.warn('embeddingHelper.generateEmbeddingOpenAi failed:', err.message);
    return null;
  }
};

// ─── Unified entry point ──────────────────────────────────────────────────────

/**
 * Generates an embedding vector for the given text.
 * Tries Cloudflare first (free); falls back to OpenAI if unavailable.
 * Returns null when neither provider is configured — callers must use LIKE search.
 *
 * @param {string} text
 * @returns {Promise<number[]|null>}
 */
const generateEmbedding = async (text) => {
  const cloudflareVector = await generateEmbeddingCloudflare(text);
  if (cloudflareVector) return cloudflareVector;
  return generateEmbeddingOpenAi(text);
};

// ─── Similarity & ranking ─────────────────────────────────────────────────────

/**
 * Computes cosine similarity between two float vectors.
 * @param {number[]} vecA
 * @param {number[]} vecB
 * @returns {number} similarity in range [-1, 1]; 0 if inputs are invalid
 */
const cosineSimilarity = (vecA, vecB) => {
  if (!Array.isArray(vecA) || !Array.isArray(vecB)) return 0;
  if (vecA.length !== vecB.length || vecA.length === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dot / denominator;
};

/**
 * Ranks articles by cosine similarity to the query embedding.
 * @param {number[]} queryEmbedding
 * @param {Array<{id:string, embedding:string|null}>} articles - articles with serialized embeddings
 * @param {number} topK
 * @returns {Array} articles sorted by similarity desc, top topK
 */
const rankArticlesBySimilarity = (queryEmbedding, articles, topK = MAX_SEARCH_RESULTS) => {
  const scored = articles.reduce((acc, article) => {
    if (!article.embedding) return acc;
    try {
      const vec = JSON.parse(article.embedding);
      const score = cosineSimilarity(queryEmbedding, vec);
      acc.push({ ...article, _score: score });
    } catch (_) {
      // Malformed embedding — skip silently
    }
    return acc;
  }, []);

  return scored
    .sort((a, b) => b._score - a._score)
    .slice(0, topK)
    .map(({ _score: _unused, ...rest }) => rest);
};

module.exports = {
  generateEmbedding,
  generateEmbeddingCloudflare,
  cosineSimilarity,
  rankArticlesBySimilarity,
  EMBEDDING_DIMENSIONS,
  CLOUDFLARE_EMBEDDING_DIMENSIONS,
  MAX_SEARCH_RESULTS,
};
