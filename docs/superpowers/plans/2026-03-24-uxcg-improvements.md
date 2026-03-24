# UXCG Advisor Improvements — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Six improvements to the UXCG Advisor: richer embeddings, similarity threshold, related questions follow-ups, model download progress bar, stage filtering, and copy-answer button.

**Architecture:** All changes are additive — no rewrites. Richer embeddings require re-running the generate script. UI additions go into UXCGAdvisor.tsx. The semantic-search module gets a threshold filter.

**Tech Stack:** Next.js 15, React 19, TypeScript, @browser-ai/transformers-js, ai SDK

---

## File Map

| File | Change | Purpose |
|------|--------|---------|
| `scripts/generate-embeddings.ts` | Modify | Include answer text in embedding input |
| `data/uxcg-vectors.json` | Regenerate | New vectors with richer content |
| `lib/semantic-search.ts` | Modify | Add score threshold, expose model progress |
| `types/uxcg.ts` | Modify | Add stage label type |
| `components/UXCGAdvisor.tsx` | Modify | Progress bar, related Qs, stage filter, copy button |

---

### Task 1: Richer Embeddings (title + aliases + answers)

**Files:**
- Modify: `scripts/generate-embeddings.ts:22-24`
- Regenerate: `data/uxcg-vectors.json`

Currently the script embeds only `title + aliases`. Adding answer text gives the semantic search much richer signal.

- [ ] **Step 1: Update the embedding text construction**

In `scripts/generate-embeddings.ts`, change line 23 from:
```typescript
const searchText = [question.t, ...question.a].join(' ');
```
to:
```typescript
// Load answers for this question
const questionAnswers = answersData[String(question.n)] || [];
// Strip {{biasId}} refs from answers — we want the content, not the IDs
const cleanedAnswers = questionAnswers
  .map((a: string) => a.replace(/\{\{\d+\}\}/g, '').trim())
  .join(' ');
const searchText = [question.t, ...question.a, cleanedAnswers].join(' ');
```

Also add the answers import at the top of the script:
```typescript
const answersData = JSON.parse(
  readFileSync(resolve(__dirname, '../data/uxcg-answers.json'), 'utf-8')
);
```

- [ ] **Step 2: Re-run the embedding generation**

```bash
npm run generate-embeddings
```

Expected: 63 vectors regenerated, each now incorporating answer content. File size will increase slightly.

- [ ] **Step 3: Verify the new vectors**

```bash
node -e "const v = require('./data/uxcg-vectors.json'); console.log('Entries:', v.length, 'Dims:', v[0].embedding.length);"
```

Expected: `Entries: 63 Dims: 384`

- [ ] **Step 4: Commit**

```bash
git add scripts/generate-embeddings.ts data/uxcg-vectors.json
git commit -m "feat: richer embeddings with answer text for better semantic search"
```

---

### Task 2: Similarity Score Threshold

**Files:**
- Modify: `lib/semantic-search.ts:25-51`

Filter out results below a cosine similarity threshold so weak matches don't clutter results.

- [ ] **Step 1: Add threshold to semanticSearch**

In `lib/semantic-search.ts`, update the `semanticSearch` function. After sorting and slicing topK, filter by threshold:

```typescript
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
```

- [ ] **Step 2: Update the no-results message in UXCGAdvisor.tsx**

In `handleSearch` (around line 445), the existing "no results" text is fine:
`"I couldn't find a strong match. Try rephrasing your challenge."`

No change needed — already handles empty results.

- [ ] **Step 3: Commit**

```bash
git add lib/semantic-search.ts
git commit -m "feat: add minimum similarity threshold to filter weak matches"
```

---

### Task 3: Related Questions Follow-up

**Files:**
- Modify: `types/uxcg.ts` — add related questions to ChatMessage
- Modify: `components/UXCGAdvisor.tsx` — show related Qs after results

After showing result cards, display "Explore related topics" chips using the `r` (related questions) field from the matched results.

- [ ] **Step 1: Add `relatedQuestions` to ChatMessage type**

In `types/uxcg.ts`, update the ChatMessage interface:

```typescript
export interface ChatMessage {
  id: string;
  role: MessageRole;
  text?: string;
  results?: SearchResult[];
  chips?: Chip[];
  relatedQuestions?: Question[];
  isTyping?: boolean;
}
```

- [ ] **Step 2: Collect and show related questions after results**

In `components/UXCGAdvisor.tsx`, in both `handleSearch` (when showing results directly, no cluster match) and `handleChipClick` (after chip selection), after `addMessage` with results, add a follow-up message with related questions:

```typescript
// After the results message, gather related questions
const relatedIds = new Set<number>();
const resultQIds = new Set(filtered.map(r => r.question.n));
for (const r of filtered) {
  for (const relId of r.question.r) {
    if (!resultQIds.has(relId)) relatedIds.add(relId);
  }
}
if (relatedIds.size > 0) {
  const questionMap = new Map(typedDataset.questions.map(q => [q.n, q]));
  const related = [...relatedIds]
    .slice(0, 4)
    .map(id => questionMap.get(id))
    .filter(Boolean) as Question[];
  if (related.length > 0) {
    addMessage({
      role: 'bot',
      text: 'You might also want to explore:',
      relatedQuestions: related,
    });
  }
}
```

- [ ] **Step 3: Render related questions as clickable chips**

In the message rendering section of UXCGAdvisor.tsx (around line 740-780, inside the bot message bubble), add rendering for `relatedQuestions`:

```tsx
{msg.relatedQuestions && !msg.isTyping && (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
    {msg.relatedQuestions.map((q) => (
      <button
        key={q.n}
        onClick={() => handleSearch(q.t)}
        style={{
          borderRadius: T.radiusPill,
          border: `1px solid ${T.border}`,
          backgroundColor: T.surface,
          color: T.textSecondary,
          padding: '7px 16px',
          fontSize: '13px',
          fontWeight: 500,
          fontFamily: T.fontBody,
          cursor: 'pointer',
          transition: 'all 0.2s ease',
        }}
      >
        Q{q.n}: {q.t.length > 40 ? q.t.substring(0, 40) + '...' : q.t}
      </button>
    ))}
  </div>
)}
```

- [ ] **Step 4: Commit**

```bash
git add types/uxcg.ts components/UXCGAdvisor.tsx
git commit -m "feat: related questions follow-up chips after results"
```

---

### Task 4: Model Download Progress Bar

**Files:**
- Modify: `lib/semantic-search.ts` — expose progress callback
- Modify: `components/UXCGAdvisor.tsx` — render progress bar instead of spinner

Replace the static "Warming up..." spinner with a real download progress bar.

- [ ] **Step 1: Update preloadModel to accept a progress callback**

In `lib/semantic-search.ts`, update the model initialization and preloadModel:

```typescript
const embeddingModel = transformersJS.embedding('Xenova/all-MiniLM-L6-v2', {
  pooling: 'mean',
  normalize: true,
  dtype: 'fp32',
});

export async function preloadModel(
  onProgress?: (progress: number) => void,
): Promise<void> {
  const availability = await embeddingModel.availability();
  if (availability === 'downloadable' && onProgress) {
    await embeddingModel.createSessionWithProgress(onProgress);
  }
  // Run a warmup embed to ensure the pipeline is ready
  await embed({ model: embeddingModel, value: 'warmup' });
}
```

- [ ] **Step 2: Add progress state and update the loading UI**

In `UXCGAdvisor.tsx`, add state:

```typescript
const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
```

Update the useEffect that calls preloadModel:

```typescript
useEffect(() => {
  preloadModel((progress) => {
    setDownloadProgress(Math.round(progress * 100));
  })
    .then(() => setIsModelLoading(false))
    .catch((err) => {
      console.error('Model load failed:', err);
      setIsModelLoading(false);
    });
}, []);
```

Replace the spinner div in the loading state section with:

```tsx
{isModelLoading && (
  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ textAlign: 'center', width: '280px' }}>
      <p style={{ fontSize: '15px', fontWeight: 500, color: T.text, margin: '0 0 14px', fontFamily: T.fontBody }}>
        {downloadProgress !== null ? 'Downloading bias engine...' : 'Warming up...'}
      </p>
      {downloadProgress !== null ? (
        <div style={{ width: '100%', height: '6px', backgroundColor: T.borderLight, borderRadius: '3px', overflow: 'hidden' }}>
          <div style={{
            width: `${downloadProgress}%`,
            height: '100%',
            backgroundColor: T.accent,
            borderRadius: '3px',
            transition: 'width 0.3s ease',
          }} />
        </div>
      ) : (
        <div style={{ width: 32, height: 32, border: `2.5px solid ${T.borderLight}`, borderTopColor: T.accent, borderRadius: '50%', animation: 'uxcg-spin 0.8s linear infinite', margin: '0 auto' }} />
      )}
      <p style={{ fontSize: '12px', color: T.textMuted, margin: '10px 0 0', fontFamily: T.fontBody }}>
        {downloadProgress !== null ? `${downloadProgress}%` : '~23 MB, cached after first load'}
      </p>
    </div>
  </div>
)}
```

- [ ] **Step 3: Commit**

```bash
git add lib/semantic-search.ts components/UXCGAdvisor.tsx
git commit -m "feat: real download progress bar for model loading"
```

---

### Task 5: Stage Filter Bar

**Files:**
- Modify: `components/UXCGAdvisor.tsx` — add filter UI below header

The dataset has `tags` per question (1=Team Assembly, 2=Development, 3=Marketing, 4=Released, 5=Monitoring). Add a filter bar so users can scope results to their project stage.

- [ ] **Step 1: Add stage constants and filter state**

In `UXCGAdvisor.tsx`, add after the SUGGESTIONS constant:

```typescript
const STAGES = [
  { id: 1, label: 'Team', color: '#0071DA' },
  { id: 2, label: 'Development', color: '#77A34B' },
  { id: 3, label: 'Marketing', color: '#7D4BA3' },
  { id: 4, label: 'Released', color: '#C5A800' },
  { id: 5, label: 'Monitoring', color: '#C55C00' },
] as const;
```

Add state in the main component:
```typescript
const [activeStage, setActiveStage] = useState<number | null>(null);
```

- [ ] **Step 2: Filter results by stage**

In `handleSearch`, after getting `results` from `semanticSearch`, filter:

```typescript
const stageFiltered = activeStage
  ? results.filter(r => r.question.tags.includes(activeStage))
  : results;
```

Use `stageFiltered` instead of `results` for the rest of the function (cluster matching, showing results). Apply the same filter in `handleChipClick`.

- [ ] **Step 3: Render the stage filter bar below the header**

Add between the header and the messages area:

```tsx
<div style={{
  display: 'flex',
  gap: '6px',
  padding: '8px 20px',
  borderBottom: `1px solid ${T.borderLight}`,
  backgroundColor: T.surface,
  overflowX: 'auto',
  justifyContent: 'center',
}}>
  <button
    onClick={() => setActiveStage(null)}
    style={{
      padding: '4px 12px',
      borderRadius: T.radiusPill,
      border: `1px solid ${!activeStage ? T.accent : T.border}`,
      backgroundColor: !activeStage ? T.accentSoft : 'transparent',
      color: !activeStage ? T.accent : T.textMuted,
      fontSize: '11px',
      fontWeight: 600,
      fontFamily: T.fontBody,
      cursor: 'pointer',
      transition: 'all 0.15s ease',
    }}
  >
    All stages
  </button>
  {STAGES.map((stage) => (
    <button
      key={stage.id}
      onClick={() => setActiveStage(activeStage === stage.id ? null : stage.id)}
      style={{
        padding: '4px 12px',
        borderRadius: T.radiusPill,
        border: `1px solid ${activeStage === stage.id ? stage.color : T.border}`,
        backgroundColor: activeStage === stage.id ? stage.color + '18' : 'transparent',
        color: activeStage === stage.id ? stage.color : T.textMuted,
        fontSize: '11px',
        fontWeight: 600,
        fontFamily: T.fontBody,
        cursor: 'pointer',
        transition: 'all 0.15s ease',
      }}
    >
      {stage.label}
    </button>
  ))}
</div>
```

- [ ] **Step 4: Commit**

```bash
git add components/UXCGAdvisor.tsx
git commit -m "feat: stage filter bar (Team/Development/Marketing/Released/Monitoring)"
```

---

### Task 6: Copy Answer Button

**Files:**
- Modify: `components/UXCGAdvisor.tsx` — add copy button per answer

Add a small copy icon next to each answer snippet so users can paste them into docs/Slack.

- [ ] **Step 1: Add a CopyButton sub-component**

Add before the `ResultCard` component:

```tsx
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    // Strip {{biasId}} markers for clean clipboard text
    const clean = text.replace(/\{\{\d+\}\}/g, '').replace(/^\.\s*/, '').trim();
    navigator.clipboard.writeText(clean);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <button
      onClick={handleCopy}
      title="Copy to clipboard"
      style={{
        flexShrink: 0,
        width: 24,
        height: 24,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '6px',
        border: 'none',
        backgroundColor: copied ? T.accentSoft : 'transparent',
        color: copied ? T.accent : T.textMuted,
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        fontSize: '12px',
      }}
    >
      {copied ? '✓' : '⎘'}
    </button>
  );
}
```

- [ ] **Step 2: Add CopyButton to each answer row**

In the answer rendering loop inside ResultCard, wrap each answer `<p>` in a flex container with the copy button:

```tsx
<div key={i} style={{ display: 'flex', gap: '6px', alignItems: 'flex-start', margin: i === 0 ? 0 : '8px 0 0' }}>
  <p style={{
    flex: 1,
    fontSize: '12.5px',
    lineHeight: 1.65,
    color: T.textSecondary,
    margin: 0,
    fontFamily: T.fontBody,
    paddingLeft: '12px',
    borderLeft: `2px solid ${T.borderLight}`,
  }}>
    {renderAnswerText(expanded ? ans : (ans.length > 220 ? ans.substring(0, 220) + '...' : ans))}
  </p>
  <CopyButton text={ans} />
</div>
```

- [ ] **Step 3: Commit**

```bash
git add components/UXCGAdvisor.tsx
git commit -m "feat: copy-to-clipboard button for each answer snippet"
```

---

## Verification

After all tasks:

1. **Vectors regenerated:** `node -e "console.log(require('./data/uxcg-vectors.json').length)"` → 63
2. **TypeScript clean:** `npx tsc --noEmit`
3. **Dev server:** `npm run dev` — no errors
4. **Manual test:**
   - Type "nobody's buying the premium plan" → should get pricing-related results (better than before thanks to richer embeddings)
   - Type "asdfghjkl" → should get "no strong match" (threshold filter working)
   - After results appear, "Explore related topics" chips should appear
   - Click a stage filter → results scoped to that stage
   - Click ⎘ on an answer → text copied to clipboard
   - First load → real progress bar instead of spinner
