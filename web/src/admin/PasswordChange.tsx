import { useState, type FormEvent } from 'react';
import { api } from '../api.ts';
import { StatusLine, useAction } from './useAction.tsx';

export function PasswordChange() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const { busy, status, setStatus, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (next !== repeat) {
      setStatus({ kind: 'error', text: 'Die neuen Passwörter stimmen nicht überein.' });
      return;
    }
    const ok = await run(() => api.post('/api/admin/password', { current, next }), 'Passwort geändert.');
    if (ok) {
      setCurrent('');
      setNext('');
      setRepeat('');
    }
  }

  return (
    <form className="card form-card" onSubmit={submit}>
      <h2>Passwort ändern</h2>
      <label>
        Aktuelles Passwort
        <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label>
        Neues Passwort (mind. 6 Zeichen)
        <input type="password" value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label>
        Neues Passwort wiederholen
        <input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
      </label>
      <div className="row">
        <button className="primary" disabled={busy || !current || !next}>
          Ändern
        </button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}
