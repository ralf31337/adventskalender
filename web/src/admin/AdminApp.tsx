import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { AdminStatus } from '../../../shared/types.ts';
import { api, errorMessage } from '../api.ts';
import { QuestionsEditor } from './QuestionsEditor.tsx';
import { AiSettings } from './AiSettings.tsx';
import { BackgroundSettings } from './BackgroundSettings.tsx';
import { UsersList } from './UsersList.tsx';
import { PasswordChange } from './PasswordChange.tsx';

const TABS = [
  { id: 'questions', label: 'Fragen' },
  { id: 'ai', label: 'KI' },
  { id: 'background', label: 'Hintergrund' },
  { id: 'users', label: 'Benutzer' },
  { id: 'password', label: 'Passwort' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export function AdminApp() {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [tab, setTab] = useState<TabId>('questions');

  const refresh = useCallback(() => {
    api.get<AdminStatus>('/api/admin/status').then(setStatus).catch(console.error);
  }, []);

  useEffect(refresh, [refresh]);

  async function logout() {
    await api.post('/api/admin/logout');
    refresh();
  }

  if (!status) return null;
  if (!status.passwordSet) return <PasswordGate mode="setup" onDone={refresh} />;
  if (!status.loggedIn) return <PasswordGate mode="login" onDone={refresh} />;

  return (
    <div className="admin-page">
      <header className="admin-header">
        <h1>Adventskalender · Admin</h1>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'tab active' : 'tab'} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="admin-header-actions">
          <a className="ghost button" href="/">
            Zum Kalender
          </a>
          <button className="ghost" onClick={logout}>
            Abmelden
          </button>
        </div>
      </header>
      <main className="admin-main">
        {tab === 'questions' && <QuestionsEditor />}
        {tab === 'ai' && <AiSettings />}
        {tab === 'background' && <BackgroundSettings />}
        {tab === 'users' && <UsersList />}
        {tab === 'password' && <PasswordChange />}
      </main>
    </div>
  );
}

function PasswordGate({ mode, onDone }: { mode: 'setup' | 'login'; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSetup = mode === 'setup';

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isSetup && password !== repeat) {
      setError('Die Passwörter stimmen nicht überein.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post(isSetup ? '/api/admin/setup' : '/api/admin/login', { password });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="center-screen admin-gate">
      <form className="card login-card" onSubmit={submit}>
        <div className="login-icon">🔐</div>
        <h1>{isSetup ? 'Passwort festlegen' : 'Admin-Anmeldung'}</h1>
        {isSetup && <p>Lege jetzt das Admin-Passwort fest (mindestens 6 Zeichen).</p>}
        <input type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Passwort" />
        {isSetup && (
          <input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} placeholder="Passwort wiederholen" />
        )}
        {error && <div className="error">{error}</div>}
        <button className="primary" disabled={busy || !password}>
          {isSetup ? 'Festlegen' : 'Anmelden'}
        </button>
      </form>
    </main>
  );
}
