import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { ChatMessage, ChatResponse, DoorDetail } from '../../../shared/types.ts';
import { api, ApiError, errorMessage } from '../api.ts';
import { SnowBurst } from '../components/SnowBurst.tsx';

interface Props {
  day: number;
  onClose: () => void;
  onUnauthorized: () => void;
}

export function DoorChat({ day, onClose, onUnauthorized }: Props) {
  const [door, setDoor] = useState<DoorDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const handleError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) onUnauthorized();
      else setError(errorMessage(e));
    },
    [onUnauthorized],
  );

  useEffect(() => {
    let cancelled = false;
    api
      .post<DoorDetail>(`/api/doors/${day}/open`)
      .then((detail) => {
        if (cancelled) return;
        setDoor(detail);
        setMessages(detail.messages);
      })
      .catch((e) => !cancelled && handleError(e));
    return () => {
      cancelled = true;
    };
  }, [day, handleError]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, pending]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const text = input.trim();
    if (!text || pending) return;
    setPending(text);
    setInput('');
    setError(null);
    try {
      const result = await api.post<ChatResponse>(`/api/doors/${day}/chat`, { message: text });
      setMessages((m) => [...m, result.userMessage, result.reply]);
      setDoor((d) => (d ? { ...d, solved: result.solved } : d));
      if (result.justSolved) setCelebrate(true);
    } catch (e) {
      setInput(text);
      handleError(e);
    } finally {
      setPending(null);
      inputRef.current?.focus();
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  }

  const finishCelebration = useCallback(() => setCelebrate(false), []);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="chat card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Türchen ${day}`}>
        <header className="chat-header">
          <div className="chat-day">{day}</div>
          <div className="chat-title">
            <h2>Türchen {day}</h2>
            {door && <p className="chat-question">{door.question}</p>}
          </div>
          {door?.solved && <span className="badge static">gelöst</span>}
          <button className="ghost close" onClick={onClose} aria-label="Schließen">
            ✕
          </button>
        </header>

        <div className="chat-messages" ref={listRef}>
          {!door && !error && <div className="typing">Flocke schließt das Türchen auf …</div>}
          {messages.map((m, i) => (
            <div key={i} className={`bubble ${m.role}`}>
              {m.content}
            </div>
          ))}
          {pending && (
            <>
              <div className="bubble user">{pending}</div>
              <div className="bubble assistant typing-dots" aria-label="Flocke schreibt">
                <span />
                <span />
                <span />
              </div>
            </>
          )}
        </div>

        {error && <div className="error">{error}</div>}

        <form className="chat-input" onSubmit={send}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={door?.solved ? 'Plaudere weiter mit Flocke …' : 'Deine Antwort, eine Frage oder ein Hinweis-Wunsch …'}
            maxLength={1000}
            rows={1}
            disabled={!door}
          />
          <button className="primary" disabled={!door || !input.trim() || pending !== null}>
            Senden
          </button>
        </form>
      </section>
      {celebrate && <SnowBurst onDone={finishCelebration} />}
    </div>
  );
}
