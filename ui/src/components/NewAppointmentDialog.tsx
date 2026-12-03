import { useEffect, useState } from "react";
import { createAppointment, searchPatients } from "../api";
import type { PatientMatch, Provider, NewAppointment } from "../api";
import type { Appointment, Operatory } from "../data/demo";

export type Prefill = {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm, snapped to 10 minutes
  operatoryId?: string;
  lengthMin?: number;
};

type Props = {
  prefill: Prefill;
  operatories: Operatory[];
  providers: Provider[];
  onClose: () => void;
  onSaved: (apt: Appointment) => void;
};

const LENGTHS = [10, 20, 30, 40, 50, 60, 90, 120];

export function NewAppointmentDialog({ prefill, operatories, providers, onClose, onSaved }: Props) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<PatientMatch[]>([]);
  const [patient, setPatient] = useState<PatientMatch | null>(null);
  const [date, setDate] = useState(prefill.date);
  const [time, setTime] = useState(prefill.time);
  const [lengthMin, setLengthMin] = useState(prefill.lengthMin ?? 30);
  const [operatoryId, setOperatoryId] = useState(prefill.operatoryId ?? operatories[0]?.id ?? "");
  const [providerId, setProviderId] = useState(providers[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      searchPatients(query)
        .then((rows) => active && setMatches(rows))
        .catch((err) => active && setError(String(err)));
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const submit = async () => {
    setError(null);
    if (!patient) return setError("Choose a patient first.");
    if (!date || !time) return setError("Choose a date and start time.");
    if (!operatoryId) return setError("Choose an operatory.");
    if (!providerId) return setError("Choose a provider.");
    const payload: NewAppointment = {
      patNum: patient.patNum,
      start: `${date}T${time}:00`,
      lengthMin,
      operatoryId,
      providerId,
      notes: notes.trim(),
    };
    setSaving(true);
    try {
      const apt = await createAppointment(payload);
      onSaved(apt);
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="dialog wide"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="dialog-title">New appointment</div>

        <div className="dialog-grid">
          <fieldset className="group">
            <legend>Patient</legend>
            <label className="field">
              <span>Search name or phone</span>
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type at least one letter"
              />
            </label>
            <div className="match-list" role="listbox" aria-label="Matching patients">
              {matches.length === 0 && <div className="muted pad">No matches yet.</div>}
              {matches.map((m) => (
                <button
                  type="button"
                  key={m.patNum}
                  role="option"
                  aria-selected={patient?.patNum === m.patNum}
                  className={`match ${patient?.patNum === m.patNum ? "is-picked" : ""}`}
                  onClick={() => setPatient(m)}
                >
                  <span>{m.name}</span>
                  <span className="muted">#{m.patNum}</span>
                </button>
              ))}
            </div>
            <div className="picked">
              {patient ? (
                <>
                  <strong>{patient.name}</strong> · chart #{patient.patNum}
                  {patient.birthDate && <span className="muted"> · born {patient.birthDate}</span>}
                </>
              ) : (
                <span className="muted">No patient chosen</span>
              )}
            </div>
          </fieldset>

          <fieldset className="group">
            <legend>When and where</legend>
            <label className="field">
              <span>Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="field">
              <span>Start</span>
              <input type="time" step={600} value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            <label className="field">
              <span>Length</span>
              <select value={lengthMin} onChange={(e) => setLengthMin(Number(e.target.value))}>
                {LENGTHS.map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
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
          </fieldset>
        </div>

        <label className="field full">
          <span>Notes</span>
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-default" disabled={saving}>
            {saving ? "Scheduling…" : "Schedule"}
          </button>
        </div>
      </form>
    </div>
  );
}
