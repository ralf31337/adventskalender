export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  at: string;
}

export interface DoorSummary {
  day: number;
  unlocked: boolean;
  opened: boolean;
  solved: boolean;
}

export interface CalendarResponse {
  keyword: string;
  today: string;
  hasBackground: boolean;
  backgroundVersion: string | null;
  doors: DoorSummary[];
}

export interface DoorDetail {
  day: number;
  question: string;
  solved: boolean;
  messages: ChatMessage[];
}

export interface ChatResponse {
  reply: ChatMessage;
  userMessage: ChatMessage;
  solved: boolean;
  justSolved: boolean;
}

export interface Question {
  day: number;
  question: string;
  answer: string;
  hint?: string;
}

export interface Settings {
  ollamaHost: string;
  ollamaPort: number;
  model: string;
  persona: string;
  backgroundFile?: string;
}

export interface AdminStatus {
  passwordSet: boolean;
  loggedIn: boolean;
}

export interface AdminUser {
  id: string;
  keyword: string;
  opened: number;
  solved: number;
  unlockAll: boolean;
  lastActivity: string | null;
}
