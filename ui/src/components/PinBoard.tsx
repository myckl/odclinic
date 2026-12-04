import { useEffect, useState } from "react";
import { listWaitlist, removeWaitlist, scheduleWaitlist } from "../api";
import type { Provider, WaitlistCard } from "../api";
import type { Operatory } from "../data/demo";

type Props = {
  operatories: Operatory[];
  providers: Provider[];
  onChanged: () => void;
};

const MINUTES = [9 * 60, 10 * 60, 11 * 60, 13 * 60, 14 * 60, 15 * 60];

export function PinBoard({ operatories, providers, onChanged }: Props) {
  const [cards, setCards] = useState<WaitlistCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scheduleFor, setScheduleFor] = useState<WaitlistCard | null>(null);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("09:00");
  const [operatoryId, setOperatoryId] = useState(operatories[0]?.id ?? "");
  const [providerId, setProviderId] = useState(providers[0]?.id ?? "");
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    setLoading(true);
    setError(null);
    try {
      setCards(await listWaitlist());
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
  }, []);

  const confirm = async () => {
    if (!scheduleFor) return;
    setBusy(true);
    setError(null);
    try {
      const [h, m] = time.split(":").map(Number);
      await scheduleWaitlist({
        aptNum: scheduleFor.aptNum,
        date,
        startMin: h * 60 + m,
        operatoryId,
        providerId,
      });
      setScheduleFor(null);
      await reload();
      onChanged();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (aptNum: number) => {
    setBusy(true);
    setError(null);
    try {
      await removeWaitlist(aptNum);
      await reload();
      onChanged();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pin-board">
      <div className="pin-board-head">
        <span>Pin board</span>
        <span className="muted small">({cards.length})</span>
      </div>

      {loading && <div className="pin-empty">Loading…</div>}
      {error && <div className="form-error">{error}</div>}
      {!loading && cards.length === 0 && (
        <div className="pin-empty">No patients pinned. Move an appointment here to unschedule it.</div>
      )}

      {cards.map((card) => (
        <div key={card.aptNum} className="pin-card">
          <div className="pin-card-name">{card.patient}</div>
          <div className="muted small">{card.lengthMin} min · {card.status}</div>
          {card.notes && <div className="muted small">{card.notes}</div>}
          <div className="pin-card-actions">
            <button
              type="button"
              className="btn btn-small"
              disabled={busy}
              onClick={() => {
                setScheduleFor(card);
                setOperatoryId(card.operatoryId || operatories[0]?.id || "");
                setDate(new Date().toISOString().slice(0, 10));
              }}
            >
              Schedule
            </button>
            <button
              type="button"
              className="btn btn-small"
              disabled={busy}
              onClick={() => void remove(card.aptNum)}
            >
              Remove
            </button>
          </div>
        </div>
      ))}

      {scheduleFor && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setScheduleFor(null)}>
          <form
            className="dialog"
            onSubmit={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            <div className="dialog-title">Schedule {scheduleFor.patient}</div>
            <div className="dialog-body">
              <label className="field">
                <span>Date</span>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              <label className="field">
                <span>Start</span>
                <select value={time} onChange={(e) => setTime(e.target.value)}>
                  {MINUTES.map((m) => {
                    const h = Math.floor(m / 60);
                    const min = m % 60;
                    const v = `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
                    return (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    );
                  })}
                </select>
              </label>
              <label className="field">
                <span>Operatory</span>
                <select value={operatoryId} onChange={(e) => setOperatoryId(e.target.value)}>
                  {operatories.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.name} ({op.abbr})
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Provider</span>
                <select value={providerId} onChange={(e) => setProviderId(e.target.value)}>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.abbr})
                    </option>
                  ))}
                </select>
              </label>
              {error && <div className="form-error">{error}</div>}
            </div>
            <div className="dialog-actions">
              <button type="button" className="btn" onClick={() => setScheduleFor(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-default" disabled={busy}>
                {busy ? "Scheduling…" : "Schedule"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
