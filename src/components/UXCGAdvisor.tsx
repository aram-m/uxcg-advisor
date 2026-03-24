'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { ChatMessage, Dataset, VectorEntry, SearchResult, Chip, Bias } from '../types/uxcg';
import { semanticSearch, getExtractor } from '../lib/semantic-search';
import { clusters, findMatchingCluster } from '../lib/search-clusters';
import dataset from '../data/uxcg-dataset.json';
import vectors from '../data/uxcg-vectors.json';

// ── Constants ──────────────────────────────────────────────

const SUGGESTIONS = [
  "I'm working on a pricing page",
  "Users hate our latest redesign",
  "Building an onboarding flow",
  "Our landing page isn't converting",
  "Working on a gambling product",
  "We need to build trust with users",
  "My team isn't collaborating well",
  "Our notifications feel spammy",
];

const COLORS = [
  { bg: '#EEEDFE', text: '#3C3489' },
  { bg: '#E1F5EE', text: '#085041' },
  { bg: '#FAECE7', text: '#712B13' },
  { bg: '#FBEAF0', text: '#72243E' },
  { bg: '#E6F1FB', text: '#0C447C' },
  { bg: '#EAF3DE', text: '#27500A' },
  { bg: '#FAEEDA', text: '#633806' },
];

const TYPING_DELAY_MS = 750;

// ── Helpers ────────────────────────────────────────────────

let msgCounter = 0;
function nextId(): string {
  return `msg-${++msgCounter}`;
}

const biasMap = new Map((dataset as Dataset).biases.map((b) => [b.number, b]));

function getBias(id: number): Bias | undefined {
  return biasMap.get(id);
}

// ── Sub-components ─────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-4 py-3">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-2 h-2 rounded-full bg-gray-400"
          style={{
            animation: 'uxcg-bounce 1s infinite',
            animationDelay: `${i * 0.15}s`,
          }}
        />
      ))}
    </div>
  );
}

function BiasTag({ biasId, index }: { biasId: number; index: number }) {
  const bias = getBias(biasId);
  if (!bias) return null;
  const color = COLORS[index % COLORS.length];
  return (
    <a
      href={`https://keepsimple.io/uxcore/${bias.slug}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium transition-opacity hover:opacity-80"
      style={{ backgroundColor: color.bg, color: color.text }}
      title={bias.title}
    >
      {bias.title}
    </a>
  );
}

function ResultCard({
  result,
  index,
}: {
  result: SearchResult;
  index: number;
}) {
  const { question } = result;
  const biases = question.b;

  return (
    <div
      className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm"
      style={{
        animation: 'uxcg-slideUp 0.35s ease-out both',
        animationDelay: `${index * 100}ms`,
      }}
    >
      <div className="mb-2 flex items-start gap-2">
        <span className="flex-shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-lg bg-gray-100 text-xs font-bold text-gray-600">
          {question.n}
        </span>
        <h3 className="text-sm font-semibold text-gray-900 leading-snug">
          {question.t}
        </h3>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {biases.map((biasId, i) => (
          <BiasTag key={biasId} biasId={biasId} index={i} />
        ))}
      </div>

      <a
        href={`https://keepsimple.io/uxcg/${question.s}`}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors"
      >
        Read more &rarr;
      </a>
    </div>
  );
}

function ChipButton({
  chip,
  onClick,
}: {
  chip: Chip;
  onClick: (chip: Chip) => void;
}) {
  return (
    <button
      onClick={() => onClick(chip)}
      className="rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-sm text-gray-700 shadow-sm transition-all hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 active:scale-95"
    >
      {chip.label}
    </button>
  );
}

// ── Main Component ─────────────────────────────────────────

export function UXCGAdvisor() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [pendingResults, setPendingResults] = useState<SearchResult[] | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const typedDataset = dataset as Dataset;
  const typedVectors = vectors as VectorEntry[];

  // Preload model on mount
  useEffect(() => {
    getExtractor()
      .then(() => setIsModelLoading(false))
      .catch(() => setIsModelLoading(false));
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages]);

  const addMessage = useCallback((msg: Omit<ChatMessage, 'id'>) => {
    setMessages((prev) => [...prev, { ...msg, id: nextId() }]);
  }, []);

  const removeTyping = useCallback(() => {
    setMessages((prev) => prev.filter((m) => !m.isTyping));
  }, []);

  const handleSearch = useCallback(
    async (query: string) => {
      addMessage({ role: 'user', text: query });
      addMessage({ role: 'bot', isTyping: true });

      const results = await semanticSearch(
        query,
        typedVectors,
        typedDataset.questions,
        5
      );

      await new Promise((r) => setTimeout(r, TYPING_DELAY_MS));
      removeTyping();

      const resultQIds = results.map((r) => r.question.n);
      const cluster = findMatchingCluster(resultQIds);

      if (cluster) {
        setPendingResults(results);
        addMessage({
          role: 'bot',
          text: `I found some matches related to **${cluster.label}**. Which area are you focused on?`,
          chips: cluster.chips,
        });
      } else {
        setPendingResults(null);
        addMessage({
          role: 'bot',
          text: results.length > 0
            ? "Here's what I found:"
            : "I couldn't find a strong match. Try describing your challenge differently.",
          results: results.length > 0 ? results : undefined,
        });
      }
    },
    [typedVectors, typedDataset.questions, addMessage, removeTyping]
  );

  const handleChipClick = useCallback(
    async (chip: Chip) => {
      addMessage({ role: 'user', text: chip.label });
      addMessage({ role: 'bot', isTyping: true });

      await new Promise((r) => setTimeout(r, TYPING_DELAY_MS));
      removeTyping();

      // Filter to questions matching this chip, or fall back to pending results
      const chipQuestionSet = new Set(chip.questionIds);
      let filtered: SearchResult[] = [];

      if (pendingResults) {
        filtered = pendingResults.filter((r) =>
          chipQuestionSet.has(r.question.n)
        );
      }

      // If no overlap with pending results, look up questions directly
      if (filtered.length === 0) {
        const questionMap = new Map(
          typedDataset.questions.map((q) => [q.n, q])
        );
        filtered = chip.questionIds
          .map((id) => questionMap.get(id))
          .filter(Boolean)
          .map((q) => ({ question: q!, score: 1 }));
      }

      setPendingResults(null);
      addMessage({
        role: 'bot',
        text: filtered.length > 0
          ? 'Here are the most relevant cognitive biases:'
          : "I couldn't find a strong match. Try describing your challenge differently.",
        results: filtered.length > 0 ? filtered : undefined,
      });
    },
    [pendingResults, typedDataset.questions, addMessage, removeTyping]
  );

  const handleSubmit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || isModelLoading) return;
      setInput('');
      handleSearch(trimmed);
    },
    [input, isModelLoading, handleSearch]
  );

  const handleSuggestionClick = useCallback(
    (suggestion: string) => {
      if (isModelLoading) return;
      handleSearch(suggestion);
    },
    [isModelLoading, handleSearch]
  );

  const handleNewChat = useCallback(() => {
    setMessages([]);
    setPendingResults(null);
    setInput('');
    msgCounter = 0;
    inputRef.current?.focus();
  }, []);

  const isEmpty = messages.length === 0;

  return (
    <div className="flex flex-col h-[600px] max-w-2xl mx-auto rounded-2xl border border-gray-200 bg-gray-50 shadow-lg overflow-hidden font-sans">
      {/* Keyframes */}
      <style>{`
        @keyframes uxcg-bounce {
          0%, 60%, 100% { transform: translateY(0); }
          30% { transform: translateY(-8px); }
        }
        @keyframes uxcg-slideUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes uxcg-fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 bg-white">
        <div>
          <h2 className="text-base font-bold text-gray-900">UX Core Guide</h2>
          <p className="text-xs text-gray-500">Cognitive bias advisor</p>
        </div>
        {!isEmpty && (
          <button
            onClick={handleNewChat}
            className="text-xs font-medium text-gray-500 hover:text-gray-800 transition-colors px-3 py-1.5 rounded-lg hover:bg-gray-100"
          >
            New chat
          </button>
        )}
      </div>

      {/* Messages area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {/* Loading state */}
        {isModelLoading && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center space-y-2">
              <div className="w-6 h-6 border-2 border-gray-300 border-t-teal-500 rounded-full animate-spin mx-auto" />
              <p className="text-sm text-gray-500">Warming up the bias engine...</p>
              <p className="text-xs text-gray-400">Downloading model (~23MB, cached after first load)</p>
            </div>
          </div>
        )}

        {/* Empty state with suggestions */}
        {isEmpty && !isModelLoading && (
          <div
            className="flex flex-col items-center justify-center h-full text-center space-y-5"
            style={{ animation: 'uxcg-fadeIn 0.4s ease-out' }}
          >
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-gray-800">
                What are you working on?
              </h3>
              <p className="text-sm text-gray-500 max-w-sm">
                Describe your product challenge and I'll surface the most
                relevant cognitive biases.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-md">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => handleSuggestionClick(s)}
                  className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-600 shadow-sm transition-all hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 active:scale-95"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Chat messages */}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            style={{ animation: 'uxcg-slideUp 0.25s ease-out' }}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${
                msg.role === 'user'
                  ? 'bg-teal-600 text-white rounded-br-md'
                  : 'bg-white text-gray-800 border border-gray-100 shadow-sm rounded-bl-md'
              }`}
            >
              {/* Typing indicator */}
              {msg.isTyping && <TypingIndicator />}

              {/* Text */}
              {msg.text && !msg.isTyping && (
                <p className="text-sm leading-relaxed">{msg.text}</p>
              )}

              {/* Clarifying chips */}
              {msg.chips && !msg.isTyping && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {msg.chips.map((chip) => (
                    <ChipButton
                      key={chip.label}
                      chip={chip}
                      onClick={handleChipClick}
                    />
                  ))}
                </div>
              )}

              {/* Result cards */}
              {msg.results && !msg.isTyping && (
                <div className="space-y-3 mt-3">
                  {msg.results.map((result, i) => (
                    <ResultCard
                      key={result.question.n}
                      result={result}
                      index={i}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Input area */}
      <div className="border-t border-gray-200 bg-white px-4 py-3">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isModelLoading
                ? 'Loading model...'
                : 'Describe what you\'re working on...'
            }
            disabled={isModelLoading}
            className="flex-1 rounded-full border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 outline-none transition-colors focus:border-teal-400 focus:bg-white disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isModelLoading || !input.trim()}
            className="flex items-center justify-center w-10 h-10 rounded-full bg-teal-600 text-white transition-all hover:bg-teal-700 active:scale-95 disabled:opacity-40 disabled:hover:bg-teal-600"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 12h14m-7-7l7 7-7 7"
              />
            </svg>
          </button>
        </form>
      </div>

      {/* Footer */}
      <div className="text-center py-2 border-t border-gray-100 bg-white">
        <p className="text-[10px] text-gray-400">
          Powered by{' '}
          <a
            href="https://keepsimple.io/uxcore"
            target="_blank"
            rel="noopener noreferrer"
            className="text-gray-500 hover:text-gray-700 underline"
          >
            UX Core
          </a>{' '}
          &mdash; 105 cognitive biases, zero API calls
        </p>
      </div>
    </div>
  );
}
