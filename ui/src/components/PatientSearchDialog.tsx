import { useEffect, useState } from "react";
import { searchPatients } from "../api";
import type { PatientMatch } from "../api";

type Props = {
  onClose: () => void;
  onSelect: (patient: PatientMatch) => void;
};

export function PatientSearchDialog({ onClose, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<PatientMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!query.trim()) {
      setRows([]);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(() => {
      searchPatients(query)
        .then((result) => {
          if (!active) return;
          setRows(result);
          setError(null);
        })
        .catch((err) => {
          if (active) setError(String(err));
        })
        .finally(() => active && setLoading(false));
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog wide">
        <div className="dialog-title">Find patient</div>
        <div className="dialog-body">
          <label className="field full">
            <span>Search</span>
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="name, chart # or phone"
            />
          </label>
          <div className="match-list" role="listbox">
            {loading && <div className="pad muted">Searching…</div>}
            {!loading && rows.length === 0 && query.trim() && (
              <div className="pad muted">No matching patients.</div>
            )}
            {rows.map((row) => (
              <button
                type="button"
                key={row.patNum}
                role="option"
                className="match"
                onClick={() => onSelect(row)}
              >
                <span>{row.name}</span>
                <span className="muted">#{row.patNum} · {row.phone || "no phone"}</span>
              </button>
            ))}
          </div>
          {error && <div className="form-error">{error}</div>}
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
