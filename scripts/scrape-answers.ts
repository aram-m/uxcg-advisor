import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

interface Question {
  n: number;
  t: string;
  s: string;
  b: number[];
  r: number[];
  tags: number[];
  a: string[];
}

interface Dataset {
  biases: { number: number; title: string; slug: string }[];
  questions: Question[];
}

function cleanHtml(html: string): string {
  return html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchAnswers(slug: string): Promise<string[]> {
  const url = `https://keepsimple.io/uxcg/${slug}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const html = await res.text();

  // Extract each AnswerItem div's content
  const answers: string[] = [];
  const regex = /class="UXCGModal_AnswerItem[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*data-index|<\/div>\s*<\/div>\s*<\/div>)/g;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const cleaned = cleanHtml(match[1]);
    if (cleaned.length > 10) {
      answers.push(cleaned);
    }
  }

  // Fallback: simpler extraction if regex didn't match
  if (answers.length === 0) {
    const parts = html.split('UXCGModal_AnswerItem');
    for (let i = 1; i < parts.length; i++) {
      // Get content between first > and next AnswerItem or closing section
      const contentMatch = parts[i].match(/>([\s\S]*?)(?:<div[^>]*data-index|$)/);
      if (contentMatch) {
        const cleaned = cleanHtml(contentMatch[1]);
        if (cleaned.length > 10) {
          answers.push(cleaned);
        }
      }
    }
  }

  return answers;
}

async function main() {
  const dataset: Dataset = JSON.parse(
    readFileSync(resolve(__dirname, '../src/data/uxcg-dataset.json'), 'utf-8')
  );

  const allAnswers: Record<number, string[]> = {};
  const BATCH_SIZE = 5;

  for (let i = 0; i < dataset.questions.length; i += BATCH_SIZE) {
    const batch = dataset.questions.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (q) => {
        try {
          console.log(`[${q.n}/63] Fetching: ${q.t}`);
          const answers = await fetchAnswers(q.s);
          console.log(`  → ${answers.length} answers extracted`);
          return { n: q.n, answers };
        } catch (err) {
          console.error(`  FAILED: ${q.s} — ${err}`);
          return { n: q.n, answers: [] as string[] };
        }
      })
    );
    for (const r of results) {
      allAnswers[r.n] = r.answers;
    }
  }

  const outPath = resolve(__dirname, '../src/data/uxcg-answers.json');
  writeFileSync(outPath, JSON.stringify(allAnswers, null, 2));

  const total = Object.values(allAnswers).reduce((s, a) => s + a.length, 0);
  const empty = Object.values(allAnswers).filter(a => a.length === 0).length;
  console.log(`\nDone. ${total} answers across 63 questions. ${empty} questions with no answers.`);
  console.log(`Saved to ${outPath}`);
}

main().catch(console.error);
