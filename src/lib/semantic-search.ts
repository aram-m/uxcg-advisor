import { pipeline, type FeatureExtractionPipeline } from '@xenova/transformers';
import type { Question, SearchResult, VectorEntry } from '../types/uxcg';

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

export function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    extractorPromise = pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
      dtype: 'fp32',
    }) as Promise<FeatureExtractionPipeline>;
  }
  return extractorPromise;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function semanticSearch(
  query: string,
  vectors: VectorEntry[],
  questions: Question[],
  topK = 5
): Promise<SearchResult[]> {
  const extractor = await getExtractor();
  // With pooling: 'mean', output.data is a Float32Array of 384 dimensions
  const output = await extractor(query, { pooling: 'mean', normalize: true });
  const queryEmbedding = Array.from(output.data as Float32Array);

  const scored = vectors.map((v) => ({
    questionId: v.questionId,
    score: cosineSimilarity(queryEmbedding, v.embedding),
  }));

  scored.sort((a, b) => b.score - a.score);
  const topResults = scored.slice(0, topK);

  const questionMap = new Map(questions.map((q) => [q.n, q]));
  return topResults
    .map((r) => ({
      question: questionMap.get(r.questionId)!,
      score: r.score,
    }))
    .filter((r) => r.question != null);
}
