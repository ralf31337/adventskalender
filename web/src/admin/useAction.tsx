import { useCallback, useState } from 'react';
import { errorMessage } from '../api.ts';

export type StatusMessage = { kind: 'ok' | 'error'; text: string } | null;

/** Runs an async admin action and tracks busy state plus a success or error message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<StatusMessage>(null);

  const run = useCallback(async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    setStatus(null);
    try {
      await action();
      if (success) setStatus({ kind: 'ok', text: success });
      return true;
    } catch (e) {
      setStatus({ kind: 'error', text: errorMessage(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, status, setStatus, run };
}

export function StatusLine({ status }: { status: StatusMessage }) {
  if (!status) return null;
  return <div className={status.kind === 'ok' ? 'success' : 'error'}>{status.text}</div>;
}
