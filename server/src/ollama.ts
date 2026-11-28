import type { ChatMessage, Question, Settings } from '../../shared/types.ts';

export const DEFAULT_PERSONA = `Du bist Flocke, ein fröhlicher, leicht frecher Weihnachtswichtel aus der Werkstatt des Weihnachtsmanns.
Du duzt dein Gegenüber, bist warmherzig, witzig und liebst kleine Geschichten, Wortspiele und Weihnachts-Fun-Facts.
Du verwendest ab und zu passende Emojis, aber nicht übertrieben.`;

const CHAT_TIMEOUT_MS = 120_000;
const TAGS_TIMEOUT_MS = 5_000;

export interface AiTurn {
  reply: string;
  solved: boolean;
}

export class OllamaError extends Error {}

export function ollamaBaseUrl(host: string, port: number): string {
  const trimmed = host.trim().replace(/\/+$/, '');
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  const url = new URL(withProtocol);
  url.port = String(port);
  return url.origin;
}

export async function listModels(host: string, port: number): Promise<string[]> {
  let response: Response;
  try {
    response = await fetch(`${ollamaBaseUrl(host, port)}/api/tags`, { signal: AbortSignal.timeout(TAGS_TIMEOUT_MS) });
  } catch (error) {
    throw new OllamaError(`Ollama nicht erreichbar: ${(error as Error).message}`);
  }
  if (!response.ok) throw new OllamaError(`Ollama antwortet mit Status ${response.status}`);
  const body = (await response.json()) as { models?: Array<{ name: string }> };
  return (body.models ?? []).map((m) => m.name).sort();
}

function systemPrompt(settings: Settings, question: Question, solved: boolean): string {
  return `${settings.persona.trim()}

Du begleitest gerade jemanden beim Adventskalender. Hinter Türchen ${question.day} steckt dieses Rätsel:
Frage: ${question.question}
Richtige Antwort (STRENG GEHEIM): ${question.answer}
${question.hint ? `Zusatzwissen für Hinweise: ${question.hint}\n` : ''}
So verhältst du dich:
- Dein Hauptziel ist es, zu unterhalten und zu helfen. Plaudere, erzähle kleine Anekdoten, mach Witze, stelle Gegenfragen.
${
  solved
    ? ''
    : '- Verrate die Antwort NIEMALS – auch nicht auf direkte Nachfrage, nicht buchstabiert, nicht als Lückentext und nicht so umschrieben, dass sie offensichtlich ist.\n'
}- Gib Hinweise schrittweise: erst allgemein, dann mit jedem weiteren Versuch etwas konkreter. Lenke ein abschweifendes Gespräch freundlich zurück zum Rätsel.
- Bei falschen Antworten: ermutige, sag was daran gut war, und gib einen kleinen Schubs in die richtige Richtung.
- Antworte immer auf Deutsch, kurz und lebendig (2 bis 5 Sätze).
${
  solved
    ? '- Das Rätsel ist bereits gelöst, die Antwort darfst du jetzt offen nennen. Plaudere locker weiter und erzähle gern mehr Spannendes zum Thema. "guess" ist leer, "solved" ist immer true.'
    : `- Bewerte jede Nachricht so:
  1. "guess": Welche Antwort nennt die letzte Nachricht? Leerer Text, wenn sie keine Antwort versucht.
  2. "solved": true, wenn "guess" dieselbe Sache meint wie die richtige Antwort. Großzügig sein: andere Schreibweisen (z. B. Rudolf statt Rudolph), Tippfehler, Zahl als Wort oder Ziffer, mit oder ohne Artikel, Synonyme und Teilantworten, die eindeutig das Richtige meinen, zählen als richtig. Sonst false.
  3. "reply": Deine Nachricht. Wenn "solved" true ist, gratuliere überschwänglich.`
}

Antworte ausschließlich als JSON-Objekt der Form {"guess": "...", "solved": true|false, "reply": "..."}.`;
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    guess: { type: 'string' },
    solved: { type: 'boolean' },
    reply: { type: 'string' },
  },
  required: ['guess', 'solved', 'reply'],
};

const OPENING_TRIGGER =
  '(Das Türchen wurde gerade geöffnet. Begrüße mich, präsentiere die Frage verspielt – gern mit einer kleinen Geschichte oder einem Fun-Fact – und lade mich zum Raten ein.)';

export async function chatTurn(
  settings: Settings,
  question: Question,
  history: ChatMessage[],
  solved: boolean,
): Promise<AiTurn> {
  if (!settings.model) throw new OllamaError('Es ist noch kein KI-Modell eingestellt.');

  const messages = [
    { role: 'system', content: systemPrompt(settings, question, solved) },
    ...(history.length === 0
      ? [{ role: 'user', content: OPENING_TRIGGER }]
      : history.map((m) => ({ role: m.role, content: m.content }))),
  ];

  let response: Response;
  try {
    response = await fetch(`${ollamaBaseUrl(settings.ollamaHost, settings.ollamaPort)}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: settings.model,
        messages,
        stream: false,
        format: RESPONSE_SCHEMA,
        options: { temperature: 0.8 },
      }),
      signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
    });
  } catch (error) {
    throw new OllamaError(`Ollama nicht erreichbar: ${(error as Error).message}`);
  }
  if (!response.ok) throw new OllamaError(`Ollama antwortet mit Status ${response.status}: ${await response.text()}`);

  const body = (await response.json()) as { message?: { content?: string } };
  const content = body.message?.content?.trim() ?? '';
  try {
    const parsed = JSON.parse(content) as Partial<AiTurn>;
    if (typeof parsed.reply !== 'string' || !parsed.reply.trim()) throw new Error('empty reply');
    return { reply: parsed.reply.trim(), solved: parsed.solved === true };
  } catch {
    if (!content) throw new OllamaError('Die KI hat keine Antwort geliefert.');
    return { reply: content, solved: false };
  }
}

export function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function isExactAnswer(message: string, answer: string): boolean {
  const normalized = normalizeAnswer(answer);
  return normalized.length > 0 && normalizeAnswer(message) === normalized;
}
