import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

interface StrapiQuestion {
  id: number;
  attributes: {
    number: number;
    answers: string; // Raw text with {{biasNumber}} references
    [key: string]: any;
  };
}

async function main() {
  // Fetch one page to get the full question list from __NEXT_DATA__
  const slugs = JSON.parse(
    readFileSync(resolve(__dirname, '../data/uxcg-dataset.json'), 'utf-8')
  ).questions.map((q: any) => ({ n: q.n, s: q.s }));

  const answers: Record<number, string[]> = {};

  const BATCH_SIZE = 5;
  for (let i = 0; i < slugs.length; i += BATCH_SIZE) {
    const batch = slugs.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async ({ n, s }: { n: number; s: string }) => {
        try {
          console.log(`[${n}/63] Fetching: ${s}`);
          const res = await fetch(`https://keepsimple.io/uxcg/${s}`);
          const html = await res.text();

          // Extract __NEXT_DATA__ JSON
          const match = html.match(/__NEXT_DATA__[^>]*>(.*?)<\/script>/);
          if (!match) throw new Error('No __NEXT_DATA__ found');

          const nextData = JSON.parse(match[1]);
          const questions: StrapiQuestion[] =
            nextData.props?.pageProps?.questionsTest?.en || [];

          const question = questions.find(
            (q) => q.attributes.number === n
          );

          if (!question?.attributes?.answers) {
            throw new Error(`Question ${n} not found in page data`);
          }

          // Split answers by newline — each line is one answer
          const rawAnswers = question.attributes.answers
            .split('\n')
            .map((line: string) => line.trim())
            .filter((line: string) => line.length > 0);

          console.log(`  → ${rawAnswers.length} answers`);
          return { n, answers: rawAnswers };
        } catch (err) {
          console.error(`  FAILED: ${s} — ${err}`);
          return { n, answers: [] as string[] };
        }
      })
    );

    for (const r of results) {
      answers[r.n] = r.answers;
    }
  }

  const outPath = resolve(__dirname, '../data/uxcg-answers.json');
  writeFileSync(outPath, JSON.stringify(answers, null, 2));

  const total = Object.values(answers).reduce((s, a) => s + a.length, 0);
  const empty = Object.values(answers).filter((a) => a.length === 0).length;
  console.log(`\nDone. ${total} answers across 63 questions. ${empty} empty.`);
  console.log(`Saved to ${outPath}`);
}

main().catch(console.error);
