import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api.ts';

export function Login({ onLogin }: { onLogin: (keyword: string) => void }) {
  const [keyword, setKeyword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<{ keyword: string }>('/api/login', { keyword });
      onLogin(result.keyword);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="center-screen">
      <form className="card login-card" onSubmit={submit}>
        <div className="login-icon">🎄</div>
        <h1>Adventskalender</h1>
        <p>Gib dein Schlüsselwort ein. Mit demselben Wort findest du deinen Kalender auf jedem Gerät wieder.</p>
        <input
          autoFocus
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Schlüsselwort"
          maxLength={64}
          autoCapitalize="none"
          autoComplete="off"
        />
        {error && <div className="error">{error}</div>}
        <button className="primary" disabled={busy || !keyword.trim()}>
          Los geht’s
        </button>
      </form>
    </main>
  );
}
