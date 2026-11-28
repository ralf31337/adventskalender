import { useCallback, useEffect, useState } from 'react';
import type { AdminUser } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { StatusLine, useAction } from './useAction.tsx';

const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' });

export function UsersList() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const { busy, status, run } = useAction();

  const load = useCallback(() => run(async () => setUsers(await api.get<AdminUser[]>('/api/admin/users'))), [run]);

  useEffect(() => {
    void load();
  }, [load]);

  async function reset(user: AdminUser) {
    if (!confirm(`Fortschritt von „${user.keyword}“ zurücksetzen?`)) return;
    if (await run(() => api.post(`/api/admin/users/${user.id}/reset`), 'Zurückgesetzt.')) void load();
  }

  async function toggleUnlockAll(user: AdminUser, unlockAll: boolean) {
    const text = unlockAll ? `Alle Türchen für „${user.keyword}“ freigeschaltet.` : `„${user.keyword}“ folgt wieder dem Datum.`;
    if (await run(() => api.put(`/api/admin/users/${user.id}/unlock-all`, { unlockAll }), text)) void load();
  }

  async function remove(user: AdminUser) {
    if (!confirm(`Benutzer „${user.keyword}“ löschen?`)) return;
    if (await run(() => api.delete(`/api/admin/users/${user.id}`), 'Gelöscht.')) void load();
  }

  return (
    <section className="card form-card wide">
      <h2>Benutzer</h2>
      <StatusLine status={status} />
      {users && users.length === 0 && <p className="muted">Noch keine Benutzer.</p>}
      {users && users.length > 0 && (
        <table className="users-table">
          <thead>
            <tr>
              <th>Schlüsselwort</th>
              <th>Geöffnet</th>
              <th>Gelöst</th>
              <th>Alle Türchen offen</th>
              <th>Zuletzt aktiv</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.keyword}</td>
                <td>{u.opened}</td>
                <td>{u.solved}</td>
                <td>
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={u.unlockAll}
                    disabled={busy}
                    onChange={(e) => toggleUnlockAll(u, e.target.checked)}
                    aria-label={`Alle Türchen für ${u.keyword} freischalten`}
                  />
                </td>
                <td>{u.lastActivity ? dateFormat.format(new Date(u.lastActivity)) : '–'}</td>
                <td className="actions">
                  <button onClick={() => reset(u)} disabled={busy}>
                    Zurücksetzen
                  </button>
                  <button className="danger" onClick={() => remove(u)} disabled={busy}>
                    Löschen
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
