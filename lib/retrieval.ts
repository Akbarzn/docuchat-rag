// Tiny retrieval layer: split a document into overlapping chunks and rank
// them against a question by keyword overlap (no embeddings, no database).

export interface Chunk {
  id: number;
  text: string;
}

export function splitIntoChunks(
  text: string,
  targetSize = 900,
  overlap = 150,
): Chunk[] {
  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!normalized) return [];

  const sentences = normalized.split(/(?<=[.!?])\s+|\n+/);
  const chunks: Chunk[] = [];
  let current = "";
  for (const raw of sentences) {
    const piece = raw.trim();
    if (!piece) continue;
    if (current && current.length + piece.length + 1 > targetSize) {
      chunks.push({ id: chunks.length, text: current.trim() });
      const tail = current.slice(-overlap);
      const cut = tail.indexOf(" ");
      current = cut > 0 ? tail.slice(cut + 1) : "";
    }
    current = current ? `${current} ${piece}` : piece;
  }
  if (current.trim()) chunks.push({ id: chunks.length, text: current.trim() });
  return chunks;
}

const STOPWORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "all", "can", "had",
  "her", "was", "one", "our", "out", "has", "have", "this", "that",
  "with", "they", "been", "were", "will", "would", "there", "their",
  "what", "when", "where", "which", "who", "whom", "how", "does", "did",
  "why", "about", "into", "from", "your", "yours", "his", "hers", "its",
  "than", "then", "them", "these", "those", "should", "could", "please",
  "much", "many", "more", "most", "other", "some", "such", "only", "own",
  "same", "too", "very", "just", "also", "any", "each", "few", "per",
]);

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

export function scoreChunks(
  query: string,
  chunks: Chunk[],
  topK = 4,
): Chunk[] {
  const qTerms = [...new Set(tokenize(query))];
  if (qTerms.length === 0 || chunks.length === 0) return chunks.slice(0, topK);
  const scored = chunks.map((chunk) => {
    const freq = new Map<string, number>();
    for (const t of tokenize(chunk.text)) freq.set(t, (freq.get(t) ?? 0) + 1);
    let score = 0;
    for (const q of qTerms) {
      const f = freq.get(q) ?? 0;
      if (f > 0) score += 1 + Math.log(1 + f);
    }
    return { chunk, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const top = scored
    .filter((s) => s.score > 0)
    .slice(0, topK)
    .map((s) => s.chunk);
  // Always include the first chunk: the document's front matter (title,
  // DOI, dates) rarely wins on keyword overlap — e.g. a references section
  // full of DOIs outscores the front page for "What is the DOI?" — but it
  // is exactly where metadata questions are answered.
  if (chunks.length > 0 && !top.some((c) => c.id === 0)) {
    top.push(chunks[0]);
  }
  return top;
}
