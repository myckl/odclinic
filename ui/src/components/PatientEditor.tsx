import { useState } from "react";
import type { ReactNode } from "react";
import { savePatient } from "../api";
import type { PatientDetail, PatientInput, Provider } from "../api";

/** Status codes follow Open Dental's PatStatus. Deleted (4) is set only by Delete patient. */
export const PATIENT_STATUSES: { value: number; label: string }[] = [
  { value: 0, label: "Patient" },
  { value: 1, label: "Non-patient" },
  { value: 2, label: "Inactive" },
  { value: 3, label: "Archived" },
  { value: 5, label: "Deceased" },
  { value: 6, label: "Prospective" },
];

export const GENDERS: { value: number; label: string }[] = [
  { value: 1, label: "Female" },
  { value: 0, label: "Male" },
  { value: 2, label: "Unknown" },
  { value: 3, label: "Other" },
];

type Props = {
  /** null means a new chart. */
  patient: PatientDetail | null;
  providers: Provider[];
  correctionHistory: boolean;
  onClose: () => void;
  onSaved: (saved: PatientDetail) => void;
};

const blank: PatientDetail = {
  patNum: 0,
  lName: "",
  fName: "",
  middleI: "",
  title: "",
  birthDate: "",
  gender: 2,
  homePhone: "",
  wirelessPhone: "",
  email: "",
  address: "",
  address2: "",
  city: "",
  state: "",
  zip: "",
  patStatus: 0,
  primaryProviderId: "",
  chartNumber: "",
};

export function PatientEditor({ patient, providers, correctionHistory, onClose, onSaved }: Props) {
  const isNew = patient === null;
  const [form, setForm] = useState<PatientDetail>(patient ?? { ...blank, primaryProviderId: providers[0]?.id ?? "" });
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof PatientDetail>(key: K, value: PatientDetail[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async () => {
    setError(null);
    if (!form.lName.trim()) return setError("Last name is required.");
    const input: PatientInput = { ...form, reason };
    setSaving(true);
    try {
      onSaved(await savePatient(input));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const showStatus = form.patStatus !== 4;

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="dialog wide"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="dialog-title">{isNew ? "New patient" : `Edit patient #${form.patNum}`}</div>

        <div className="dialog-grid">
          <fieldset className="group">
            <legend>Name</legend>
            <Field label="Last name">
              <input autoFocus value={form.lName} onChange={(e) => set("lName", e.target.value)} />
            </Field>
            <Field label="First name">
              <input value={form.fName} onChange={(e) => set("fName", e.target.value)} />
            </Field>
            <Field label="Middle">
              <input value={form.middleI} onChange={(e) => set("middleI", e.target.value)} />
            </Field>
            <Field label="Title">
              <input value={form.title} onChange={(e) => set("title", e.target.value)} />
            </Field>
            <Field label="Birth date">
              <input
                type="date"
                value={form.birthDate}
                onChange={(e) => set("birthDate", e.target.value)}
              />
            </Field>
            <Field label="Gender">
              <select value={form.gender} onChange={(e) => set("gender", Number(e.target.value))}>
                {GENDERS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </Field>
          </fieldset>

          <fieldset className="group">
            <legend>Contact</legend>
            <Field label="Home phone">
              <input value={form.homePhone} onChange={(e) => set("homePhone", e.target.value)} />
            </Field>
            <Field label="Mobile">
              <input value={form.wirelessPhone} onChange={(e) => set("wirelessPhone", e.target.value)} />
            </Field>
            <Field label="Email">
              <input value={form.email} onChange={(e) => set("email", e.target.value)} />
            </Field>
            <Field label="Address">
              <input value={form.address} onChange={(e) => set("address", e.target.value)} />
            </Field>
            <Field label="Address 2">
              <input value={form.address2} onChange={(e) => set("address2", e.target.value)} />
            </Field>
            <Field label="City / State">
              <div className="inline">
                <input value={form.city} onChange={(e) => set("city", e.target.value)} />
                <input className="narrow" value={form.state} onChange={(e) => set("state", e.target.value)} />
              </div>
            </Field>
            <Field label="Zip">
              <input value={form.zip} onChange={(e) => set("zip", e.target.value)} />
            </Field>
          </fieldset>

          <fieldset className="group">
            <legend>Chart</legend>
            {!isNew && <Field label="Patient #">{form.patNum}</Field>}
            {showStatus && (
              <Field label="Status">
                <select value={form.patStatus} onChange={(e) => set("patStatus", Number(e.target.value))}>
                  {PATIENT_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Provider">
              <select
                value={form.primaryProviderId}
                onChange={(e) => set("primaryProviderId", e.target.value)}
              >
                <option value="">None</option>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.abbr})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Chart #">
              <input value={form.chartNumber} onChange={(e) => set("chartNumber", e.target.value)} />
            </Field>
            <p className="muted small">
              Each chart is an individual account. Family grouping and guarantor links are not used.
            </p>
          </fieldset>
        </div>

        {!isNew && correctionHistory && (
          <label className="field full">
            <span>Reason</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why this chart is changing (saved with the before-snapshot)"
            />
          </label>
        )}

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
            {saving ? "Saving…" : isNew ? "Create patient" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
