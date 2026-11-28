import { useCallback, useEffect, useState } from 'react';
import type { Settings } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { StatusLine, useAction } from './useAction.tsx';

export function AiSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const save = useAction();
  const test = useAction();

  const loadModels = useCallback(
    (host: string, port: number, report: boolean) =>
      test.run(async () => {
        const params = new URLSearchParams({ host, port: String(port) });
        const result = await api.get<{ models: string[] }>(`/api/admin/models?${params}`);
        setModels(result.models);
        if (report) {
          test.setStatus({
            kind: result.models.length ? 'ok' : 'error',
            text: result.models.length
              ? `Verbindung ok – ${result.models.length} Modell(e) gefunden.`
              : 'Verbindung ok, aber es sind keine Modelle installiert.',
          });
        }
      }),
    [test.run, test.setStatus],
  );

  useEffect(() => {
    void save.run(async () => {
      const loaded = await api.get<Settings>('/api/admin/settings');
      setSettings(loaded);
      void loadModels(loaded.ollamaHost, loaded.ollamaPort, false);
    });
  }, [save.run, loadModels]);

  if (!settings) return <StatusLine status={save.status} />;

  function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((s) => (s ? { ...s, [key]: value } : s));
  }

  const modelOptions = settings.model && !models.includes(settings.model) ? [settings.model, ...models] : models;

  return (
    <section className="card form-card">
      <h2>KI-Einstellungen (Ollama)</h2>
      <div className="row">
        <label className="grow">
          Host
          <input value={settings.ollamaHost} onChange={(e) => set('ollamaHost', e.target.value)} />
        </label>
        <label className="port">
          Port
          <input
            type="number"
            min={1}
            max={65535}
            value={settings.ollamaPort}
            onChange={(e) => set('ollamaPort', Number(e.target.value))}
          />
        </label>
      </div>
      <div className="row">
        <button onClick={() => loadModels(settings.ollamaHost, settings.ollamaPort, true)} disabled={test.busy}>
          {test.busy ? 'Teste …' : 'Verbindung testen'}
        </button>
        <StatusLine status={test.status} />
      </div>
      <label>
        Modell
        <select value={settings.model} onChange={(e) => set('model', e.target.value)}>
          <option value="">– bitte wählen –</option>
          {modelOptions.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <label>
        Persönlichkeit der KI
        <textarea rows={6} value={settings.persona} onChange={(e) => set('persona', e.target.value)} />
      </label>
      <p className="muted">
        Die Regeln (Antwort nie verraten, schrittweise Hinweise, Bewertung der Antwort) fügt die App automatisch hinzu.
      </p>
      <div className="row">
        <button
          className="primary"
          disabled={save.busy}
          onClick={() =>
            save.run(async () => setSettings(await api.put<Settings>('/api/admin/settings', settings)), 'Einstellungen gespeichert.')
          }
        >
          Speichern
        </button>
        <StatusLine status={save.status} />
      </div>
    </section>
  );
}
