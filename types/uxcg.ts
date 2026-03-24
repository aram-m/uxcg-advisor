export interface Bias {
  number: number;
  title: string;
  slug: string;
}

export interface Question {
  n: number;
  t: string;
  s: string;
  b: number[];
  r: number[];
  tags: number[];
  a: string[];
}

export interface Dataset {
  biases: Bias[];
  questions: Question[];
}

export interface VectorEntry {
  questionId: number;
  embedding: number[];
}

export interface SearchResult {
  question: Question;
  score: number;
}

export type MessageRole = 'user' | 'bot';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text?: string;
  results?: SearchResult[];
  chips?: Chip[];
  relatedQuestions?: Question[];
  isTyping?: boolean;
}

export interface Chip {
  label: string;
  questionIds: number[];
  biasIds: number[];
}

export interface Cluster {
  keywords: string[];
  label: string;
  chips: Chip[];
}
