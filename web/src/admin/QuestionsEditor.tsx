import { useEffect, useState } from 'react';
import type { Question } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { StatusLine, useAction } from './useAction.tsx';

export function QuestionsEditor() {
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const { busy, status, run } = useAction();

  useEffect(() => {
    void run(async () => setQuestions(await api.get<Question[]>('/api/admin/questions')));
  }, [run]);

  function update(day: number, field: keyof Omit<Question, 'day'>, value: string) {
    setQuestions((qs) => qs?.map((q) => (q.day === day ? { ...q, [field]: value } : q)) ?? null);
    setDirty(true);
  }

  async function save() {
    const ok = await run(async () => {
      setQuestions(await api.put<Question[]>('/api/admin/questions', questions));
    }, 'Fragen gespeichert.');
    if (ok) setDirty(false);
  }

  if (!questions) return <StatusLine status={status} />;

  return (
    <section>
      <div className="section-header sticky">
        <h2>Fragen &amp; Antworten</h2>
        <StatusLine status={status} />
        <button className="primary" onClick={save} disabled={busy || !dirty}>
          Speichern
        </button>
      </div>
      <p className="muted">
        Der Hinweis ist optional und gibt Flocke zusätzliches Wissen für Tipps. Antworten und Hinweise sehen die Benutzer nie.
      </p>
      <div className="question-list">
        {questions.map((q) => (
          <div key={q.day} className="card question-card">
            <div className="question-day">{q.day}</div>
            <div className="question-fields">
              <label>
                Frage
                <textarea rows={2} value={q.question} onChange={(e) => update(q.day, 'question', e.target.value)} />
              </label>
              <label>
                Antwort
                <input value={q.answer} onChange={(e) => update(q.day, 'answer', e.target.value)} />
              </label>
              <label>
                Hinweis (optional)
                <textarea rows={2} value={q.hint ?? ''} onChange={(e) => update(q.day, 'hint', e.target.value)} />
              </label>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
