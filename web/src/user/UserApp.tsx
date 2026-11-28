import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api.ts';
import { Snow } from '../components/Snow.tsx';
import { Login } from './Login.tsx';
import { Calendar } from './Calendar.tsx';

type Session = { state: 'loading' } | { state: 'anonymous' } | { state: 'user'; keyword: string };

export function UserApp() {
  const [session, setSession] = useState<Session>({ state: 'loading' });

  useEffect(() => {
    api
      .get<{ keyword: string }>('/api/me')
      .then(({ keyword }) => setSession({ state: 'user', keyword }))
      .catch((error) => {
        if (!(error instanceof ApiError) || error.status !== 401) console.error(error);
        setSession({ state: 'anonymous' });
      });
  }, []);

  const logout = useCallback(async () => {
    await api.post('/api/logout');
    setSession({ state: 'anonymous' });
  }, []);

  const unauthorized = useCallback(() => setSession({ state: 'anonymous' }), []);

  return (
    <>
      <Snow />
      {session.state === 'anonymous' && <Login onLogin={(keyword) => setSession({ state: 'user', keyword })} />}
      {session.state === 'user' && <Calendar onLogout={logout} onUnauthorized={unauthorized} />}
    </>
  );
}
