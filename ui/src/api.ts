import { demoAppointments, demoOperatories, toLocalIso } from "./data/demo";
import type { Appointment, Operatory } from "./data/demo";

/**
 * The only module that talks to the Rust backend. Inside the Tauri window
 * every call goes through `invoke`; in a plain browser (vite dev server)
 * the demo data set is used so the UI can still be previewed.
 */

export type AppInfo = {
  dbLabel: string;
  userName: string;
  canEditAppointments: boolean;
  live: boolean;
};

type RawAppointment = {
  aptNum: number;
  patNum: number;
  patient: string;
  start: string;
  lengthMin: number;
  operatoryId: string;
  status: string;
  isAsap: boolean;
  notes: string;
};

type RawOperatory = { id: string; name: string; abbr: string };

const inTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
}

function addMinutes(iso: string, minutes: number): string {
  const d = new Date(iso);
  return toLocalIso(new Date(d.getTime() + minutes * 60_000));
}

function fromRaw(raw: RawAppointment): Appointment {
  return {
    id: String(raw.aptNum),
    patient: raw.patient,
    patNum: raw.patNum,
    start: raw.start,
    end: addMinutes(raw.start, raw.lengthMin),
    lengthMin: raw.lengthMin,
    operatory: raw.operatoryId,
    status: raw.status,
    isAsap: raw.isAsap,
    notes: raw.notes,
  };
}

// Demo mode keeps its own copy so drag changes persist while the page is open.
let demoCache: { key: string; rows: Appointment[] } | null = null;

export async function getAppInfo(): Promise<AppInfo> {
  if (inTauri()) {
    const info = await call<{ dbLabel: string; userName: string; canEditAppointments: boolean }>("app_info");
    return { ...info, live: true };
  }
  return {
    dbLabel: "Demo data (browser preview)",
    userName: "Local user",
    canEditAppointments: true,
    live: false,
  };
}

export async function listOperatories(): Promise<Operatory[]> {
  if (inTauri()) {
    return call<RawOperatory[]>("list_operatories");
  }
  return demoOperatories;
}

export async function listAppointments(day: Date): Promise<Appointment[]> {
  const key = toDateKey(day);
  if (inTauri()) {
    const rows = await call<RawAppointment[]>("list_appointments", { date: key });
    return rows.map(fromRaw);
  }
  if (!demoCache || demoCache.key !== key) {
    demoCache = { key, rows: demoAppointments(day) };
  }
  return demoCache.rows;
}

export async function moveAppointment(
  apt: Appointment,
  start: string,
  lengthMin: number,
  operatoryId: string,
): Promise<Appointment> {
  if (inTauri()) {
    const raw = await call<RawAppointment>("move_appointment", {
      request: { aptNum: Number(apt.id), start, lengthMin, operatoryId },
    });
    return fromRaw(raw);
  }
  const updated: Appointment = {
    ...apt,
    start,
    end: addMinutes(start, lengthMin),
    lengthMin,
    operatory: operatoryId,
  };
  if (demoCache) {
    demoCache.rows = demoCache.rows.map((row) => (row.id === apt.id ? updated : row));
  }
  return updated;
}

export function toDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
