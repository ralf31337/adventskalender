import { useEffect, useRef, useState } from 'react';
import type { Settings } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { StatusLine, useAction } from './useAction.tsx';

const MAX_BYTES = 10 * 1024 * 1024;

export function BackgroundSettings() {
  const [hasBackground, setHasBackground] = useState(false);
  const [version, setVersion] = useState(() => Date.now());
  const fileRef = useRef<HTMLInputElement>(null);
  const { busy, status, setStatus, run } = useAction();

  useEffect(() => {
    void run(async () => setHasBackground(Boolean((await api.get<Settings>('/api/admin/settings')).backgroundFile)));
  }, [run]);

  async function upload(file: File) {
    if (file.size > MAX_BYTES) {
      setStatus({ kind: 'error', text: 'Die Datei ist größer als 10 MB.' });
      return;
    }
    const form = new FormData();
    form.append('file', file);
    const ok = await run(() => api.post('/api/admin/background', form), 'Hintergrund gespeichert.');
    if (ok) {
      setHasBackground(true);
      setVersion(Date.now());
    }
    if (fileRef.current) fileRef.current.value = '';
  }

  async function remove() {
    const ok = await run(() => api.delete('/api/admin/background'), 'Hintergrund entfernt.');
    if (ok) setHasBackground(false);
  }

  return (
    <section className="card form-card">
      <h2>Hintergrundbild</h2>
      <p className="muted">PNG, JPG oder WebP, maximal 10 MB. Ohne Bild wird ein winterlicher Farbverlauf verwendet.</p>
      <div
        className="background-preview"
        style={hasBackground ? { backgroundImage: `url(/api/background?v=${version})` } : undefined}
      >
        {!hasBackground && <span>Standard-Hintergrund</span>}
      </div>
      <div className="row">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
        {hasBackground && (
          <button className="danger" onClick={remove} disabled={busy}>
            Entfernen
          </button>
        )}
      </div>
      <StatusLine status={status} />
    </section>
  );
}
