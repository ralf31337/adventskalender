import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { CalendarResponse, DoorSummary } from '../../../shared/types.ts';
import { api, ApiError, errorMessage } from '../api.ts';
import { DoorChat } from './DoorChat.tsx';

const DOOR_ORDER = [7, 15, 2, 21, 11, 18, 4, 23, 13, 9, 1, 16, 20, 6, 12, 24, 3, 17, 10, 22, 5, 14, 19, 8];
const FLIP_MS = 650;

interface Props {
  onLogout: () => void;
  onUnauthorized: () => void;
}

export function Calendar({ onLogout, onUnauthorized }: Props) {
  const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flipping, setFlipping] = useState<number | null>(null);
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setCalendar(await api.get<CalendarResponse>('/api/calendar'));
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onUnauthorized();
      else setError(errorMessage(e));
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  function openDoor(door: DoorSummary) {
    if (!door.unlocked) {
      setToast(`Noch nicht! Türchen ${door.day} öffnet sich am ${door.day}. Dezember.`);
      return;
    }
    if (door.opened) {
      setOpenDay(door.day);
      return;
    }
    setFlipping(door.day);
    setTimeout(() => {
      setFlipping(null);
      setOpenDay(door.day);
    }, FLIP_MS);
  }

  const background: CSSProperties | undefined = calendar?.hasBackground
    ? { backgroundImage: `url(/api/background?v=${calendar.backgroundVersion})` }
    : undefined;
  const doors = calendar ? DOOR_ORDER.map((day) => calendar.doors[day - 1]) : [];
  const solvedCount = calendar?.doors.filter((d) => d.solved).length ?? 0;

  return (
    <div className="calendar-page" style={background}>
      <header className="calendar-header">
        <div>
          <h1>Adventskalender</h1>
          {calendar && (
            <span className="subtitle">
              Hallo <strong>{calendar.keyword}</strong> · {solvedCount} von 24 gelöst
            </span>
          )}
        </div>
        <button className="ghost" onClick={onLogout}>
          Abmelden
        </button>
      </header>

      {error && <div className="error banner">{error}</div>}

      <main className="door-grid">
        {doors.map((door) => (
          <button
            key={door.day}
            className={[
              'door',
              door.unlocked ? 'unlocked' : 'locked',
              door.opened && 'opened',
              door.solved && 'solved',
              flipping === door.day && 'flipping',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => openDoor(door)}
            aria-label={`Türchen ${door.day}`}
          >
            <span className="door-inside">{door.solved ? '✦' : '❄'}</span>
            <span className="door-front">
              <span className="door-number">{door.day}</span>
            </span>
            {door.solved && <span className="badge">gelöst</span>}
          </button>
        ))}
      </main>

      {toast && <div className="toast">{toast}</div>}

      {openDay !== null && (
        <DoorChat
          day={openDay}
          onClose={() => {
            setOpenDay(null);
            void load();
          }}
          onUnauthorized={onUnauthorized}
        />
      )}
    </div>
  );
}
