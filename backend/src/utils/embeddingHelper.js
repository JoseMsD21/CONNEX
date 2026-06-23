/**
 * embeddingHelper.js — OpenAI embedding generation and cosine similarity.
 *
 * Uses OpenAI text-embedding-3-small (1536 dims) when OPENAI_API_KEY is set.
 * Returns null when the key is absent — callers must fall back to LIKE search.
 * Anthropic does not expose a public embeddings API.
 */

const EMBEDDING_DIMENSIONS = 1536;
const MAX_SEARCH_RESULTS = 5;
const OPENAI_EMBEDDINGS_URL = 'https://api.openai.com/v1/embeddings';
const OPENAI_EMBEDDING_MODEL = 'text-embedding-3-small';

/**
 * Calls OpenAI embeddings API for the given text.
 * @param {string} text
 * @returns {Promise<number[]|null>} float array or null if no key / API error
 */
const generateEmbedding = async (text) => {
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
    console.warn('embeddingHelper.generateEmbedding failed:', err.message);
    return null;
  }
};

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
  cosineSimilarity,
  rankArticlesBySimilarity,
  EMBEDDING_DIMENSIONS,
  MAX_SEARCH_RESULTS,
};
