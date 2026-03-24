'use client';

import React, { useState, useRef, useEffect, useCallback, type CSSProperties } from 'react';
import type { ChatMessage, Dataset, VectorEntry, SearchResult, Chip, Bias, Question } from '@/types/uxcg';
import { semanticSearch, preloadModel } from '@/lib/semantic-search';
import { findMatchingCluster } from '@/lib/search-clusters';
import dataset from '@/data/uxcg-dataset.json';
import vectors from '@/data/uxcg-vectors.json';
import answers from '@/data/uxcg-answers.json';

// ── Design Tokens ──────────────────────────────────────────

const T = {
  // Colors
  bg: '#F6F5F1',
  bgChat: '#FAFAF8',
  surface: '#FFFFFF',
  border: '#E8E6E1',
  borderLight: '#F0EEE9',
  text: '#1C1917',
  textSecondary: '#78716C',
  textMuted: '#A8A29E',
  accent: '#0F766E',
  accentLight: '#CCFBF1',
  accentSoft: '#F0FDFA',
  userBubble: '#115E59',
  userBubbleText: '#F0FDFA',
  headerBg: '#1C1917',
  headerText: '#FAFAF8',
  headerTextMuted: '#A8A29E',
  // Typography
  fontDisplay: "'Instrument Serif', Georgia, serif",
  fontBody: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  // Spacing
  radius: '16px',
  radiusSm: '10px',
  radiusPill: '100px',
  // Shadows
  shadowSm: '0 1px 3px rgba(0,0,0,0.04), 0 1px 2px rgba(0,0,0,0.02)',
  shadowMd: '0 4px 20px rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.04)',
  shadowLg: '0 12px 40px rgba(0,0,0,0.08), 0 4px 12px rgba(0,0,0,0.04)',
  // Bias tag palette
  tagColors: [
    { bg: '#EEEDFE', text: '#3C3489' },
    { bg: '#E1F5EE', text: '#085041' },
    { bg: '#FAECE7', text: '#712B13' },
    { bg: '#FBEAF0', text: '#72243E' },
    { bg: '#E6F1FB', text: '#0C447C' },
    { bg: '#EAF3DE', text: '#27500A' },
    { bg: '#FAEEDA', text: '#633806' },
  ],
} as const;

const SUGGESTIONS = [
  "I'm working on a pricing page",
  'Users hate our latest redesign',
  'Building an onboarding flow',
  "Our landing page isn't converting",
  'Working on a gambling product',
  'We need to build trust with users',
  "My team isn't collaborating well",
  'Our notifications feel spammy',
];

const STAGES = [
  { id: 1, label: 'Team', color: '#0071DA' },
  { id: 2, label: 'Development', color: '#77A34B' },
  { id: 3, label: 'Marketing', color: '#7D4BA3' },
  { id: 4, label: 'Released', color: '#C5A800' },
  { id: 5, label: 'Monitoring', color: '#C55C00' },
] as const;

const TYPING_DELAY_MS = 750;

// ── Styles ─────────────────────────────────────────────────

const KEYFRAMES = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300..700;1,9..40,300..700&family=Instrument+Serif:ital@0;1&display=swap');

@keyframes uxcg-bounce {
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-6px); }
}
@keyframes uxcg-slideUp {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes uxcg-fadeIn {
  from { opacity: 0; transform: scale(0.98); }
  to { opacity: 1; transform: scale(1); }
}
@keyframes uxcg-spin {
  to { transform: rotate(360deg); }
}
@keyframes uxcg-pulse {
  0%, 100% { opacity: 0.4; }
  50% { opacity: 1; }
}
@keyframes uxcg-staggerIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
`;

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
    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '4px 0' }}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            backgroundColor: T.textMuted,
            animation: 'uxcg-bounce 1.2s infinite',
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
  const color = T.tagColors[index % T.tagColors.length];
  const [hovered, setHovered] = useState(false);
  return (
    <a
      href={`https://keepsimple.io/uxcore/${bias.slug}`}
      target="_blank"
      rel="noopener noreferrer"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'inline-block',
        borderRadius: T.radiusPill,
        padding: '3px 10px',
        fontSize: '11px',
        fontWeight: 500,
        fontFamily: T.fontBody,
        backgroundColor: color.bg,
        color: color.text,
        textDecoration: 'none',
        transition: 'all 0.15s ease',
        opacity: hovered ? 0.75 : 1,
        transform: hovered ? 'scale(1.03)' : 'scale(1)',
        lineHeight: '1.5',
      }}
      title={bias.title}
    >
      {bias.title}
    </a>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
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
        backgroundColor: copied ? '#F0FDFA' : 'transparent',
        color: copied ? '#0F766E' : '#A8A29E',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        fontSize: '12px',
        marginTop: '2px',
      }}
    >
      {copied ? '✓' : '⎘'}
    </button>
  );
}

const answersMap = answers as Record<string, string[]>;

function renderAnswerText(text: string): React.ReactNode[] {
  // Replace {{NUMBER}} with inline bias links
  const parts = text.split(/(\{\{\d+\}\})/g);
  return parts.map((part, i) => {
    const match = part.match(/^\{\{(\d+)\}\}$/);
    if (match) {
      const biasId = parseInt(match[1], 10);
      const bias = getBias(biasId);
      if (bias) {
        const color = T.tagColors[biasId % T.tagColors.length];
        return (
          <a
            key={i}
            href={`https://keepsimple.io/uxcore/${bias.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline',
              borderRadius: T.radiusPill,
              padding: '1px 7px',
              fontSize: '11px',
              fontWeight: 600,
              fontFamily: T.fontBody,
              backgroundColor: color.bg,
              color: color.text,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
            title={bias.title}
          >
            {bias.title}
          </a>
        );
      }
    }
    // Clean up leading ". " artifacts
    const cleaned = part.replace(/^\.\s*/, '');
    return cleaned ? <span key={i}>{cleaned}</span> : null;
  });
}

function ResultCard({ result, index }: { result: SearchResult; index: number }) {
  const { question } = result;
  const [linkHovered, setLinkHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const questionAnswers = answersMap[String(question.n)] || [];
  const previewCount = 2;

  return (
    <div
      style={{
        borderRadius: T.radiusSm,
        border: `1px solid ${T.borderLight}`,
        backgroundColor: T.surface,
        padding: '16px',
        boxShadow: T.shadowSm,
        animation: 'uxcg-staggerIn 0.4s ease-out both',
        animationDelay: `${index * 80}ms`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '12px' }}>
        <span
          style={{
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            borderRadius: '8px',
            backgroundColor: T.accentSoft,
            color: T.accent,
            fontSize: '11px',
            fontWeight: 700,
            fontFamily: T.fontBody,
          }}
        >
          {question.n}
        </span>
        <h3
          style={{
            fontSize: '14px',
            fontWeight: 600,
            color: T.text,
            lineHeight: 1.45,
            margin: 0,
            fontFamily: T.fontBody,
          }}
        >
          {question.t}
        </h3>
      </div>

      {/* Answer snippets */}
      {questionAnswers.length > 0 && (
        <div style={{ marginBottom: '14px' }}>
          {(expanded ? questionAnswers : questionAnswers.slice(0, previewCount)).map((ans, i) => (
            <div key={i} style={{ display: 'flex', gap: '6px', alignItems: 'flex-start', margin: i === 0 ? 0 : '8px 0 0' }}>
              <p
                style={{
                  flex: 1,
                  fontSize: '12.5px',
                  lineHeight: 1.65,
                  color: T.textSecondary,
                  margin: 0,
                  fontFamily: T.fontBody,
                  paddingLeft: '12px',
                  borderLeft: `2px solid ${T.borderLight}`,
                }}
              >
                {renderAnswerText(expanded ? ans : (ans.length > 220 ? ans.substring(0, 220) + '...' : ans))}
              </p>
              <CopyButton text={ans} />
            </div>
          ))}
          {questionAnswers.length > previewCount && (
            <button
              onClick={() => setExpanded(!expanded)}
              style={{
                marginTop: '8px',
                fontSize: '11px',
                fontWeight: 600,
                fontFamily: T.fontBody,
                color: T.accent,
                backgroundColor: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              {expanded ? 'Show less' : `+ ${questionAnswers.length - previewCount} more insights`}
            </button>
          )}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '14px' }}>
        {question.b.map((biasId, i) => (
          <BiasTag key={biasId} biasId={biasId} index={i} />
        ))}
      </div>

      <a
        href={`https://keepsimple.io/uxcg/${question.s}`}
        target="_blank"
        rel="noopener noreferrer"
        onMouseEnter={() => setLinkHovered(true)}
        onMouseLeave={() => setLinkHovered(false)}
        style={{
          fontSize: '12px',
          fontWeight: 600,
          fontFamily: T.fontBody,
          color: T.accent,
          textDecoration: linkHovered ? 'underline' : 'none',
          transition: 'all 0.15s ease',
          letterSpacing: '0.01em',
        }}
      >
        Read full guide &rarr;
      </a>
    </div>
  );
}

function ChipButton({ chip, onClick }: { chip: Chip; onClick: (chip: Chip) => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={() => onClick(chip)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: T.radiusPill,
        border: `1px solid ${hovered ? T.accent : T.border}`,
        backgroundColor: hovered ? T.accentSoft : T.surface,
        color: hovered ? T.accent : T.textSecondary,
        padding: '7px 16px',
        fontSize: '13px',
        fontWeight: 500,
        fontFamily: T.fontBody,
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        transform: hovered ? 'translateY(-1px)' : 'translateY(0)',
        boxShadow: hovered ? T.shadowSm : 'none',
      }}
    >
      {chip.label}
    </button>
  );
}

function SuggestionPill({ text, onClick, delay }: { text: string; onClick: () => void; delay: number }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: T.radiusPill,
        border: `1px solid ${hovered ? T.accent : T.border}`,
        backgroundColor: hovered ? T.accentSoft : T.surface,
        color: hovered ? T.accent : T.textSecondary,
        padding: '8px 18px',
        fontSize: '13px',
        fontWeight: 500,
        fontFamily: T.fontBody,
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        transform: hovered ? 'translateY(-2px)' : 'translateY(0)',
        boxShadow: hovered ? T.shadowMd : T.shadowSm,
        animation: 'uxcg-staggerIn 0.5s ease-out both',
        animationDelay: `${delay}ms`,
      }}
    >
      {text}
    </button>
  );
}

// ── Main Component ─────────────────────────────────────────

export function UXCGAdvisor() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [pendingResults, setPendingResults] = useState<SearchResult[] | null>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const [sendHovered, setSendHovered] = useState(false);
  const [newChatHovered, setNewChatHovered] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [activeStage, setActiveStage] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const typedDataset = dataset as Dataset;
  const typedVectors = vectors as VectorEntry[];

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

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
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

      const results = await semanticSearch(query, typedVectors, typedDataset.questions, 5);
      const stageFiltered = activeStage
        ? results.filter(r => r.question.tags.includes(activeStage))
        : results;
      await new Promise((r) => setTimeout(r, TYPING_DELAY_MS));
      removeTyping();

      const resultQIds = stageFiltered.map((r) => r.question.n);
      const cluster = findMatchingCluster(resultQIds);

      if (cluster) {
        setPendingResults(stageFiltered);
        addMessage({
          role: 'bot',
          text: `I found matches related to ${cluster.label}. Which area are you focused on?`,
          chips: cluster.chips,
        });
      } else {
        setPendingResults(null);
        addMessage({
          role: 'bot',
          text: stageFiltered.length > 0
            ? "Here's what I found:"
            : "I couldn't find a strong match. Try rephrasing your challenge.",
          results: stageFiltered.length > 0 ? stageFiltered : undefined,
        });

        // Show related questions as follow-up
        if (stageFiltered.length > 0) {
          const relatedIds = new Set<number>();
          const resultQIds = new Set(stageFiltered.map(r => r.question.n));
          for (const r of stageFiltered) {
            for (const relId of r.question.r) {
              if (!resultQIds.has(relId)) relatedIds.add(relId);
            }
          }
          if (relatedIds.size > 0) {
            const questionMap = new Map(typedDataset.questions.map(q => [q.n, q]));
            const related = [...relatedIds].slice(0, 4).map(id => questionMap.get(id)).filter(Boolean) as Question[];
            if (related.length > 0) {
              addMessage({ role: 'bot', text: 'You might also want to explore:', relatedQuestions: related });
            }
          }
        }
      }
    },
    [typedVectors, typedDataset.questions, addMessage, removeTyping, activeStage],
  );

  const handleChipClick = useCallback(
    async (chip: Chip) => {
      addMessage({ role: 'user', text: chip.label });
      addMessage({ role: 'bot', isTyping: true });
      await new Promise((r) => setTimeout(r, TYPING_DELAY_MS));
      removeTyping();

      const chipQuestionSet = new Set(chip.questionIds);
      let filtered: SearchResult[] = [];

      if (pendingResults) {
        filtered = pendingResults.filter((r) => chipQuestionSet.has(r.question.n));
      }
      if (filtered.length === 0) {
        const questionMap = new Map(typedDataset.questions.map((q) => [q.n, q]));
        filtered = chip.questionIds
          .map((id) => questionMap.get(id))
          .filter(Boolean)
          .map((q) => ({ question: q!, score: 1 }));
      }

      const stageFiltered = activeStage
        ? filtered.filter(r => r.question.tags.includes(activeStage))
        : filtered;

      setPendingResults(null);
      addMessage({
        role: 'bot',
        text: stageFiltered.length > 0
          ? 'Here are the most relevant cognitive biases:'
          : "I couldn't find a strong match. Try rephrasing your challenge.",
        results: stageFiltered.length > 0 ? stageFiltered : undefined,
      });

      // Show related questions as follow-up
      if (stageFiltered.length > 0) {
        const relatedIds = new Set<number>();
        const resultQIds = new Set(stageFiltered.map(r => r.question.n));
        for (const r of stageFiltered) {
          for (const relId of r.question.r) {
            if (!resultQIds.has(relId)) relatedIds.add(relId);
          }
        }
        if (relatedIds.size > 0) {
          const questionMap = new Map(typedDataset.questions.map(q => [q.n, q]));
          const related = [...relatedIds].slice(0, 4).map(id => questionMap.get(id)).filter(Boolean) as Question[];
          if (related.length > 0) {
            addMessage({ role: 'bot', text: 'You might also want to explore:', relatedQuestions: related });
          }
        }
      }
    },
    [pendingResults, typedDataset.questions, addMessage, removeTyping, activeStage],
  );

  const handleSubmit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || isModelLoading) return;
      setInput('');
      handleSearch(trimmed);
    },
    [input, isModelLoading, handleSearch],
  );

  const handleSuggestionClick = useCallback(
    (suggestion: string) => {
      if (isModelLoading) return;
      handleSearch(suggestion);
    },
    [isModelLoading, handleSearch],
  );

  const handleNewChat = useCallback(() => {
    setMessages([]);
    setPendingResults(null);
    setInput('');
    setActiveStage(null);
    msgCounter = 0;
    inputRef.current?.focus();
  }, []);

  const isEmpty = messages.length === 0;
  const canSend = !isModelLoading && input.trim().length > 0;

  // ── Inline style objects ──

  const containerStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    width: '100%',
    backgroundColor: T.bgChat,
    overflow: 'hidden',
    fontFamily: T.fontBody,
    position: 'relative',
  };

  const headerStyle: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 24px',
    backgroundColor: T.headerBg,
    borderBottom: `1px solid rgba(255,255,255,0.06)`,
  };

  const messagesStyle: CSSProperties = {
    flex: 1,
    overflowY: 'auto',
    padding: '24px 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    maxWidth: '720px',
    width: '100%',
    margin: '0 auto',
  };

  const inputBarStyle: CSSProperties = {
    padding: '14px 20px',
    maxWidth: '720px',
    width: '100%',
    margin: '0 auto',
  };

  return (
    <div style={containerStyle}>
      <style>{KEYFRAMES}</style>

      {/* ── Header ── */}
      <div style={headerStyle}>
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: '20px',
              fontWeight: 400,
              fontFamily: T.fontDisplay,
              color: T.headerText,
              letterSpacing: '-0.01em',
              lineHeight: 1.2,
            }}
          >
            UX Core Guide
          </h2>
          <p
            style={{
              margin: '2px 0 0',
              fontSize: '11px',
              fontWeight: 500,
              color: T.headerTextMuted,
              fontFamily: T.fontBody,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
            }}
          >
            Cognitive Bias Advisor
          </p>
        </div>
        {!isEmpty && (
          <button
            onClick={handleNewChat}
            onMouseEnter={() => setNewChatHovered(true)}
            onMouseLeave={() => setNewChatHovered(false)}
            style={{
              fontSize: '12px',
              fontWeight: 500,
              fontFamily: T.fontBody,
              color: newChatHovered ? T.headerText : T.headerTextMuted,
              backgroundColor: newChatHovered ? 'rgba(255,255,255,0.08)' : 'transparent',
              border: 'none',
              cursor: 'pointer',
              padding: '6px 14px',
              borderRadius: T.radiusPill,
              transition: 'all 0.2s ease',
              letterSpacing: '0.02em',
            }}
          >
            + New chat
          </button>
        )}
      </div>

      {/* Stage filter */}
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
            whiteSpace: 'nowrap',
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
              whiteSpace: 'nowrap',
            }}
          >
            {stage.label}
          </button>
        ))}
      </div>

      {/* ── Messages ── */}
      <div ref={scrollRef} style={messagesStyle}>
        {/* Loading */}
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
                <div style={{
                  width: 32, height: 32,
                  border: `2.5px solid ${T.borderLight}`,
                  borderTopColor: T.accent,
                  borderRadius: '50%',
                  animation: 'uxcg-spin 0.8s linear infinite',
                  margin: '0 auto',
                }} />
              )}
              <p style={{ fontSize: '12px', color: T.textMuted, margin: '10px 0 0', fontFamily: T.fontBody }}>
                {downloadProgress !== null ? `${downloadProgress}%` : '~23 MB, cached after first load'}
              </p>
            </div>
          </div>
        )}

        {/* Empty state */}
        {isEmpty && !isModelLoading && (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              animation: 'uxcg-fadeIn 0.5s ease-out',
              padding: '0 16px',
            }}
          >
            <h3
              style={{
                fontSize: '28px',
                fontWeight: 400,
                fontFamily: T.fontDisplay,
                color: T.text,
                margin: '0 0 8px',
                lineHeight: 1.2,
              }}
            >
              What are you working on?
            </h3>
            <p
              style={{
                fontSize: '14px',
                color: T.textSecondary,
                maxWidth: '360px',
                margin: '0 0 28px',
                lineHeight: 1.6,
                fontFamily: T.fontBody,
              }}
            >
              Describe your product challenge and I'll surface the most relevant cognitive biases
              from 105 patterns.
            </p>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: '8px',
                maxWidth: '480px',
              }}
            >
              {SUGGESTIONS.map((s, i) => (
                <SuggestionPill
                  key={s}
                  text={s}
                  onClick={() => handleSuggestionClick(s)}
                  delay={i * 60}
                />
              ))}
            </div>
          </div>
        )}

        {/* Chat messages */}
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              style={{
                display: 'flex',
                justifyContent: isUser ? 'flex-end' : 'flex-start',
                animation: 'uxcg-slideUp 0.3s ease-out',
              }}
            >
              <div
                style={{
                  maxWidth: '88%',
                  borderRadius: isUser ? '18px 18px 6px 18px' : '18px 18px 18px 6px',
                  padding: msg.isTyping ? '12px 16px' : '12px 18px',
                  backgroundColor: isUser ? T.userBubble : T.surface,
                  color: isUser ? T.userBubbleText : T.text,
                  border: isUser ? 'none' : `1px solid ${T.borderLight}`,
                  boxShadow: isUser ? 'none' : T.shadowSm,
                  fontFamily: T.fontBody,
                }}
              >
                {msg.isTyping && <TypingIndicator />}

                {msg.text && !msg.isTyping && (
                  <p style={{ fontSize: '14px', lineHeight: 1.6, margin: 0 }}>{msg.text}</p>
                )}

                {msg.chips && !msg.isTyping && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
                    {msg.chips.map((chip) => (
                      <ChipButton key={chip.label} chip={chip} onClick={handleChipClick} />
                    ))}
                  </div>
                )}

                {msg.results && !msg.isTyping && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '14px' }}>
                    {msg.results.map((result, i) => (
                      <ResultCard key={result.question.n} result={result} index={i} />
                    ))}
                  </div>
                )}

                {msg.relatedQuestions && !msg.isTyping && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
                    {msg.relatedQuestions.map((q) => (
                      <button
                        key={q.n}
                        onClick={() => handleSearch(q.t)}
                        style={{
                          borderRadius: '100px',
                          border: '1px solid #E8E6E1',
                          backgroundColor: '#FFFFFF',
                          color: '#78716C',
                          padding: '7px 16px',
                          fontSize: '13px',
                          fontWeight: 500,
                          fontFamily: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                        }}
                      >
                        {q.t.length > 45 ? q.t.substring(0, 45) + '...' : q.t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Input ── */}
      <div style={{ borderTop: `1px solid ${T.borderLight}`, backgroundColor: T.surface }}>
      <div style={inputBarStyle}>
        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            placeholder={isModelLoading ? 'Loading model...' : 'Describe what you\'re working on...'}
            disabled={isModelLoading}
            style={{
              flex: 1,
              borderRadius: T.radiusPill,
              border: `1.5px solid ${inputFocused ? T.accent : T.border}`,
              backgroundColor: inputFocused ? T.surface : T.bg,
              color: T.text,
              padding: '12px 20px',
              fontSize: '14px',
              fontFamily: T.fontBody,
              outline: 'none',
              transition: 'all 0.2s ease',
              opacity: isModelLoading ? 0.5 : 1,
            }}
          />
          <button
            type="submit"
            disabled={!canSend}
            onMouseEnter={() => setSendHovered(true)}
            onMouseLeave={() => setSendHovered(false)}
            style={{
              width: 42,
              height: 42,
              borderRadius: '50%',
              border: 'none',
              backgroundColor: canSend ? (sendHovered ? '#0D9488' : T.accent) : T.borderLight,
              color: canSend ? '#FFFFFF' : T.textMuted,
              cursor: canSend ? 'pointer' : 'default',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s ease',
              transform: sendHovered && canSend ? 'scale(1.05)' : 'scale(1)',
              flexShrink: 0,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </button>
        </form>
      </div>
      </div>

      {/* ── Footer ── */}
      <div style={{ borderTop: `1px solid ${T.borderLight}`, backgroundColor: T.surface }}>
      <div
        style={{
          textAlign: 'center',
          padding: '10px 20px',
          maxWidth: '720px',
          width: '100%',
          margin: '0 auto',
        }}
      >
        <p
          style={{
            fontSize: '10px',
            color: T.textMuted,
            margin: 0,
            fontFamily: T.fontBody,
            letterSpacing: '0.03em',
          }}
        >
          Powered by{' '}
          <a
            href="https://keepsimple.io/uxcore"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: T.textSecondary, textDecoration: 'none' }}
          >
            UX Core
          </a>{' '}
          &mdash; 105 cognitive biases, zero API calls
        </p>
      </div>
      </div>
    </div>
  );
}
