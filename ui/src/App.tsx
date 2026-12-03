import { useMemo, useState } from "react";
import { MenuBar } from "./components/MenuBar";
import { MiniCalendar } from "./components/MiniCalendar";
import { AppointmentGrid } from "./components/AppointmentGrid";
import { demoAppointments, operatories } from "./data/demo";
import type { Appointment } from "./data/demo";

const MODULES = ["Appointments", "Family", "Chart", "Treatment Plan", "Account", "Reports", "Setup"];

export default function App() {
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [module, setModule] = useState("Appointments");
  const [message, setMessage] = useState<string | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>(() => demoAppointments(new Date()));
  const [openedId, setOpenedId] = useState<string | null>(null);

  const dayAppointments = useMemo(
    () =>
      appointments.filter(
        (apt) => apt.start.slice(0, 10) === toDateKey(selectedDate),
      ),
    [appointments, selectedDate],
  );

  const marked = useMemo(() => {
    const set = new Set<string>();
    appointments.forEach((apt) => {
      const d = new Date(apt.start);
      set.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    });
    return set;
  }, [appointments]);

  const opened = appointments.find((a) => a.id === openedId) ?? null;

  const actions = {
    refresh: () => setMessage("Refreshed from the demo data set."),
    findPatient: () => setMessage("Patient search will open the Family list."),
    newPatient: () => setMessage("New patient is available once the Family module is connected."),
    newAppointment: () => setMessage("New appointment is available once the scheduling API is connected."),
    goToday: () => setSelectedDate(new Date()),
    setView: () => setMessage("Day view is the only schedule view in this build."),
    openModule: (name: string) => {
      setModule(name);
      setMessage(name === "Appointments" ? null : `${name} is not connected yet in this build.`);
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

          <div className="panel">
            <div className="panel-title">Pin board</div>
            <div className="panel-body muted">No patients pinned. Drop an appointment here to unschedule it.</div>
          </div>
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
                <strong className="schedule-date">
                  {selectedDate.toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </strong>
                <span className="muted">
                  {dayAppointments.length} appointment{dayAppointments.length === 1 ? "" : "s"} · drag to
                  move, drag the bottom edge to change length
                </span>
              </div>
              <AppointmentGrid
                date={selectedDate}
                operatories={operatories}
                appointments={appointments}
                onChange={setAppointments}
                onOpen={(apt) => setOpenedId(apt.id)}
              />
            </>
          ) : (
            <div className="placeholder">
              <h2>{module}</h2>
              <p className="muted">This module is not connected to the Rust backend in this build.</p>
            </div>
          )}
        </main>
      </div>

      {opened && (
        <div className="dialog-backdrop" onClick={() => setOpenedId(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-title">Appointment</div>
            <div className="dialog-body">
              <div>
                <strong>{opened.patient}</strong> · chart #{opened.patNum}
              </div>
              <div className="muted">
                {opened.start.replace("T", " ")} – {opened.end.slice(11)} · {opened.operatory} · {opened.status}
              </div>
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
        <span>{message ?? "Ready"}</span>
        <span>Demo data · not connected to MySQL</span>
      </div>
    </div>
  );
}

function toDateKey(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
