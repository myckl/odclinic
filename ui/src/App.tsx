import { useEffect, useMemo, useState } from "react";
import { MenuBar } from "./components/MenuBar";
import { MiniCalendar } from "./components/MiniCalendar";
import { AppointmentGrid } from "./components/AppointmentGrid";
import { NewAppointmentDialog } from "./components/NewAppointmentDialog";
import type { Prefill } from "./components/NewAppointmentDialog";
import { PatientSearchDialog } from "./components/PatientSearchDialog";
import { PinBoard } from "./components/PinBoard";
import { FamilyView } from "./components/FamilyView";
import { getAppInfo, listAppointments, listOperatories, listProviders, moveAppointment, toDateKey } from "./api";
import type { AppInfo, Provider } from "./api";
import { demoOperatories } from "./data/demo";
import type { Appointment, Operatory } from "./data/demo";

const MODULES = ["Appointments", "Family", "Chart", "Treatment Plan", "Account", "Reports", "Setup"];

export default function App() {
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [module, setModule] = useState("Appointments");
  const [message, setMessage] = useState<string | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [operatories, setOperatories] = useState<Operatory[]>(demoOperatories);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [newPrefill, setNewPrefill] = useState<Prefill | null>(null);
  const [patientSearchOpen, setPatientSearchOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<{ patNum: number; name: string } | null>(null);
  const [familySelected, setFamilySelected] = useState<number | null>(null);
  const [familyEditor, setFamilyEditor] = useState<"new" | "edit" | null>(null);

  useEffect(() => {
    getAppInfo().then(setInfo).catch((err) => setMessage(String(err)));
    listOperatories()
      .then(setOperatories)
      .catch((err) => setMessage(`Could not load operatories: ${err}`));
    listProviders()
      .then(setProviders)
      .catch((err) => setMessage(`Could not load providers: ${err}`));
  }, []);

  const openNew = (date: Date, time = "09:00", operatoryId?: string) => {
    if (!info?.canEditAppointments) {
      setMessage("Appointment editing is turned off or not permitted for this user.");
      return;
    }
    setNewPrefill({ date: toDateKey(date), time, operatoryId });
  };

  useEffect(() => {
    let active = true;
    listAppointments(selectedDate)
      .then((rows) => active && setAppointments(rows))
      .catch((err) => active && setMessage(`Could not load appointments: ${err}`));
    return () => {
      active = false;
    };
  }, [selectedDate, reloadToken]);

  const marked = useMemo(() => {
    const set = new Set<string>();
    appointments.forEach((apt) => {
      const d = new Date(apt.start);
      set.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    });
    return set;
  }, [appointments]);

  const opened = appointments.find((a) => a.id === openedId) ?? null;
  const canEdit = info?.canEditAppointments ?? false;

  const handleMove = async (apt: Appointment, start: string, lengthMin: number, operatoryId: string) => {
    const previous = apt;
    setAppointments((rows) =>
      rows.map((row) => (row.id === apt.id ? { ...row, start, lengthMin, operatory: operatoryId } : row)),
    );
    try {
      const saved = await moveAppointment(previous, start, lengthMin, operatoryId);
      setAppointments((rows) => rows.map((row) => (row.id === saved.id ? saved : row)));
      setMessage(`Appointment saved for ${saved.start.slice(11, 16)} (${lengthMin} min)`);
    } catch (err) {
      setMessage(`Not saved: ${err}`);
      setReloadToken((n) => n + 1);
    }
  };

  const actions = {
    refresh: () => setReloadToken((n) => n + 1),
    findPatient: () => setPatientSearchOpen(true),
    newPatient: () => {
      setModule("Family");
      setFamilyEditor("new");
    },
    editPatient: () => {
      if (familySelected === null) {
        setModule("Family");
        setMessage("Select a chart in Family, then choose Edit patient.");
        return;
      }
      setModule("Family");
      setFamilyEditor("edit");
    },
    newAppointment: () => openNew(selectedDate),
    goToday: () => setSelectedDate(new Date()),
    setView: () => setMessage("Day view is the only schedule view in this build."),
    openModule: (name: string) => {
      setModule(name);
      setMessage(
        name === "Appointments" || name === "Family" ? null : `${name} is not connected yet in this build.`,
      );
    },
    about: () => setMessage("odclinic web client · Open Dental 24.3 workflow port"),
  };

  return (
    <div className="app">
      <MenuBar actions={actions} />

      <div className="toolbar">
        {MODULES.map((m) => (
          <button
            key={m}
            className={`toolbar-btn ${module === m ? "is-active" : ""}`}
            onClick={() => actions.openModule(m)}
          >
            {m}
          </button>
        ))}
      </div>

      <div className="workspace">
        <aside className="sidebar">
          <MiniCalendar selected={selectedDate} onSelect={setSelectedDate} markedDays={marked} />

          <PinBoard operatories={operatories} providers={providers} onChanged={() => setReloadToken((n) => n + 1)} />
        </aside>

        <main className="main">
          {module === "Appointments" ? (
            <>
              <div className="schedule-bar">
                <button className="btn" onClick={() => setSelectedDate(addDays(selectedDate, -1))}>
                  ‹ Prev
                </button>
                <button className="btn" onClick={() => setSelectedDate(new Date())}>
                  Today
                </button>
                <button className="btn" onClick={() => setSelectedDate(addDays(selectedDate, 1))}>
                  Next ›
                </button>
                <button className="btn btn-default" onClick={() => openNew(selectedDate)}>
                  New appointment
                </button>
                <strong className="schedule-date">
                  {selectedDate.toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </strong>
                <span className="muted">
                  {appointments.length} appointment{appointments.length === 1 ? "" : "s"} ·{" "}
                  {canEdit ? "drag to move, drag the bottom edge to change length" : "read only"}
                </span>
              </div>
              <AppointmentGrid
                date={selectedDate}
                operatories={operatories}
                appointments={appointments}
                canEdit={canEdit}
                onMove={handleMove}
                onOpen={(apt) => setOpenedId(apt.id)}
                onSlot={(start, operatoryId) =>
                  openNew(selectedDate, `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`, operatoryId)
                }
              />
            </>
          ) : module === "Family" ? (
            <FamilyView
              selected={familySelected}
              onSelect={setFamilySelected}
              editor={familyEditor}
              onEditor={setFamilyEditor}
              providers={providers}
              onChanged={() => setReloadToken((n) => n + 1)}
              onMessage={setMessage}
            />
          ) : (
            <div className="placeholder">
              <h2>{module}</h2>
              <p className="muted">This module is not connected to the Rust backend in this build.</p>
            </div>
          )}
        </main>
      </div>

      {patientSearchOpen && (
        <PatientSearchDialog
          onClose={() => setPatientSearchOpen(false)}
          onSelect={(patient) => {
            setSelectedPatient({ patNum: patient.patNum, name: patient.name });
            setPatientSearchOpen(false);
            setMessage(`Selected ${patient.name} (#${patient.patNum})`);
          }}
        />
      )}

      {newPrefill && (
        <NewAppointmentDialog
          prefill={newPrefill}
          operatories={operatories}
          providers={providers}
          onClose={() => setNewPrefill(null)}
          onSaved={(apt) => {
            setNewPrefill(null);
            setMessage(`Scheduled ${apt.patient} at ${apt.start.slice(11, 16)} (${apt.lengthMin} min)`);
            setReloadToken((n) => n + 1);
          }}
        />
      )}

      {opened && (
        <div className="dialog-backdrop" onClick={() => setOpenedId(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-title">Appointment</div>
            <div className="dialog-body">
              <div>
                <strong>{opened.patient}</strong> · chart #{opened.patNum}
              </div>
              <div className="muted">
                {opened.start.replace("T", " ")} · {opened.lengthMin} min · {opened.operatory} · {opened.status}
              </div>
              {opened.isAsap && <div>ASAP</div>}
            </div>
            <div className="dialog-actions">
              <button className="btn" onClick={() => setOpenedId(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="statusbar">
        <span>{message ?? (selectedPatient ? `Patient: ${selectedPatient.name} (#${selectedPatient.patNum})` : "Ready")}</span>
        <span>
          {info ? `${info.dbLabel} · ${info.userName}` : "Starting…"} · {toDateKey(selectedDate)}
        </span>
      </div>
    </div>
  );
}

function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
