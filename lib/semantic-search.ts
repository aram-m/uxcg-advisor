import { embed } from 'ai';
import { transformersJS, TransformersJSEmbeddingModel } from '@browser-ai/transformers-js';
import type { Question, SearchResult, VectorEntry } from '@/types/uxcg';

const embeddingModel = transformersJS.embedding('Xenova/all-MiniLM-L6-v2', {
  pooling: 'mean',
  normalize: true,
  dtype: 'fp32',
});

export async function preloadModel(
  onProgress?: (progress: number) => void,
): Promise<void> {
  const concreteModel = embeddingModel as TransformersJSEmbeddingModel;
  const availability = await concreteModel.availability();
  if (availability === 'downloadable' && onProgress) {
    await concreteModel.createSessionWithProgress(onProgress);
  }
  await embed({ model: embeddingModel, value: 'warmup' });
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
  topK = 5,
  minScore = 0.25,
): Promise<SearchResult[]> {
  const { embedding: queryEmbedding } = await embed({
    model: embeddingModel,
    value: query,
  });

  const scored = vectors.map((v) => ({
    questionId: v.questionId,
    score: cosineSimilarity(queryEmbedding, v.embedding),
  }));

  scored.sort((a, b) => b.score - a.score);
  const topResults = scored.slice(0, topK).filter((r) => r.score >= minScore);

  const questionMap = new Map(questions.map((q) => [q.n, q]));
  return topResults
    .map((r) => ({
      question: questionMap.get(r.questionId)!,
      score: r.score,
    }))
    .filter((r) => r.question != null);
}
