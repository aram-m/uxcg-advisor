import { pipeline } from '@huggingface/transformers';
import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { Dataset, VectorEntry } from '../src/types/uxcg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function generateEmbeddings() {
  const dataset: Dataset = JSON.parse(
    readFileSync(resolve(__dirname, '../src/data/uxcg-dataset.json'), 'utf-8')
  );

  console.log('Loading model...');
  const extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
    dtype: 'fp32',
  });

  const vectors: VectorEntry[] = [];

  for (const question of dataset.questions) {
    const searchText = [question.t, ...question.a].join(' ');
    console.log(`[${question.n}/63] Embedding: "${question.t}"`);

    // With pooling: 'mean', output is a Tensor with .data as Float32Array (384 dims)
    const output = await extractor(searchText, { pooling: 'mean', normalize: true });
    vectors.push({
      questionId: question.n,
      embedding: Array.from(output.data as Float32Array),
    });
  }

  const outPath = resolve(__dirname, '../src/data/uxcg-vectors.json');
  writeFileSync(outPath, JSON.stringify(vectors));
  console.log(`\nSaved ${vectors.length} vectors to ${outPath}`);
}

generateEmbeddings().catch(console.error);
