import { useEffect, useState } from "react";
import { deletePatient, getFamilyAccess, getPatient, listFamily } from "../api";
import type { FamilyAccess, FamilyRow, PatientDetail, Provider } from "../api";
import { PatientEditor, PATIENT_STATUSES } from "./PatientEditor";

type Props = {
  selected: number | null;
  onSelect: (patNum: number | null) => void;
  editor: "new" | "edit" | null;
  onEditor: (mode: "new" | "edit" | null) => void;
  providers: Provider[];
  onChanged: () => void;
  onMessage: (text: string) => void;
};

const statusLabel = (code: number) =>
  PATIENT_STATUSES.find((s) => s.value === code)?.label ?? (code === 4 ? "Deleted" : `Status ${code}`);

export function FamilyView({
  selected,
  onSelect,
  editor,
  onEditor,
  providers,
  onChanged,
  onMessage,
}: Props) {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<FamilyRow[]>([]);
  const [access, setAccess] = useState<FamilyAccess | null>(null);
  const [detail, setDetail] = useState<PatientDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [pendingEdit, setPendingEdit] = useState(false);

  useEffect(() => {
    getFamilyAccess().then(setAccess).catch((err) => setError(String(err)));
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      listFamily(query)
        .then((result) => {
          if (!active) return;
          setRows(result);
          setError(null);
        })
        .catch((err) => active && setError(String(err)))
        .finally(() => active && setLoading(false));
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, reloadToken]);

  useEffect(() => {
    setConfirmDelete(false);
    if (selected === null) {
      setDetail(null);
      return;
    }
    let active = true;
    getPatient(selected)
      .then((d) => {
        if (!active) return;
        setDetail(d);
        if (pendingEdit) {
          setPendingEdit(false);
          onEditor("edit");
        }
      })
      .catch((err) => active && setError(String(err)));
    return () => {
      active = false;
    };
    // pendingEdit is read once per selection; onEditor is stable enough for this load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, reloadToken]);

  const reload = () => setReloadToken((n) => n + 1);

  const remove = async () => {
    if (selected === null) return;
    setBusy(true);
    setError(null);
    try {
      await deletePatient(selected);
      onMessage(`Patient #${selected} deleted. The chart is kept with status Deleted.`);
      onSelect(null);
      reload();
      onChanged();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="family">
      <div className="family-toolbar">
        <input
          className="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, chart # or phone"
          aria-label="Search patients"
        />
        {access?.canCreate && (
          <button className="btn btn-default" onClick={() => onEditor("new")}>
            New patient
          </button>
        )}
        {access?.canEdit && detail && (
          <button className="btn" onClick={() => onEditor("edit")}>
            Edit patient
          </button>
        )}
        {access?.canDelete && detail && !confirmDelete && (
          <button className="btn" onClick={() => setConfirmDelete(true)} disabled={busy}>
            Delete patient
          </button>
        )}
        {confirmDelete && detail && (
          <>
            <span className="warn">Delete {detail.lName}? The chart stays on file as Deleted.</span>
            <button className="btn" onClick={() => setConfirmDelete(false)} disabled={busy}>
              Keep
            </button>
            <button className="btn btn-danger" onClick={() => void remove()} disabled={busy}>
              Delete
            </button>
          </>
        )}
        <span className="muted grow">
          {loading ? "Searching…" : `${rows.length} chart${rows.length === 1 ? "" : "s"}`}
          {" · each chart is an individual account"}
        </span>
      </div>

      {error && <div className="form-error">{error}</div>}

      <div className="family-body">
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Num</th>
                <th>Last name</th>
                <th>First name</th>
                <th>Birth date</th>
                <th>Phone</th>
                <th>Provider</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted pad">
                    {query.trim() ? "No charts match that search." : "No patients yet. Use New patient to add one."}
                  </td>
                </tr>
              )}
              {rows.map((row) => (
                <tr
                  key={row.patNum}
                  className={selected === row.patNum ? "is-selected" : ""}
                  onClick={() => {
                    setPendingEdit(false);
                    onSelect(row.patNum);
                  }}
                  onDoubleClick={() => {
                    if (!access?.canEdit) return;
                    setPendingEdit(true);
                    onSelect(row.patNum);
                  }}
                >
                  <td>{row.patNum}</td>
                  <td>{row.lName}</td>
                  <td>{row.fName}</td>
                  <td>{row.birthDate}</td>
                  <td>{row.phone}</td>
                  <td>{row.provider}</td>
                  <td>{statusLabel(row.patStatus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <aside className="chart-card">
          {!detail && <div className="muted pad">Select a chart to see its details.</div>}
          {detail && (
            <>
              <div className="chart-name">
                {detail.lName}
                {detail.fName ? `, ${detail.fName}` : ""}
              </div>
              <div className="muted small">
                Chart #{detail.patNum} · {statusLabel(detail.patStatus)}
              </div>
              <dl className="facts">
                <dt>Birth date</dt>
                <dd>{detail.birthDate || "—"}</dd>
                <dt>Home phone</dt>
                <dd>{detail.homePhone || "—"}</dd>
                <dt>Mobile</dt>
                <dd>{detail.wirelessPhone || "—"}</dd>
                <dt>Email</dt>
                <dd>{detail.email || "—"}</dd>
                <dt>Address</dt>
                <dd>
                  {[detail.address, detail.address2, detail.city, detail.state, detail.zip]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </dd>
                <dt>Provider</dt>
                <dd>
                  {providers.find((p) => p.id === detail.primaryProviderId)?.abbr ?? "—"}
                </dd>
              </dl>
            </>
          )}
        </aside>
      </div>

      {editor && (editor === "new" || (detail && detail.patNum === selected)) && (
        <PatientEditor
          patient={editor === "edit" ? detail : null}
          providers={providers}
          correctionHistory={access?.correctionHistory ?? false}
          onClose={() => onEditor(null)}
          onSaved={(saved) => {
            onEditor(null);
            onSelect(saved.patNum);
            onMessage(`Saved ${saved.lName}${saved.fName ? `, ${saved.fName}` : ""} (chart #${saved.patNum})`);
            reload();
            onChanged();
          }}
        />
      )}
    </div>
  );
}
