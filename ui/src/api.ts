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

export type Provider = { id: string; name: string; abbr: string };

export type PatientMatch = {
  patNum: number;
  name: string;
  phone: string;
  birthDate: string;
};

export type NewAppointment = {
  patNum: number;
  start: string;
  lengthMin: number;
  operatoryId: string;
  providerId: string;
  notes: string;
};

const demoProviders: Provider[] = [
  { id: "1", name: "Dr. Brian Albert", abbr: "DOC1" },
  { id: "2", name: "Dr. Sarah Lexington", abbr: "HYG2" },
  { id: "3", name: "Doctor Overflow", abbr: "HYG1" },
];

const demoPatients: PatientMatch[] = [
  { patNum: 11, name: "Allowed, Allen", phone: "(253)687-9654", birthDate: "1980-06-05" },
  { patNum: 12, name: "Allowed, Anna", phone: "(253)687-9654", birthDate: "1984-02-07" },
  { patNum: 13, name: "Copay, Candi", phone: "(245)698-3265", birthDate: "1990-03-08" },
  { patNum: 15, name: "Smith, John", phone: "(536)624-5871", birthDate: "1979-06-23" },
  { patNum: 9, name: "Medicaid, Marvin", phone: "", birthDate: "1964-06-08" },
];

export async function listProviders(): Promise<Provider[]> {
  if (inTauri()) {
    return call<Provider[]>("list_providers");
  }
  return demoProviders;
}

export async function searchPatients(query: string): Promise<PatientMatch[]> {
  if (inTauri()) {
    return call<PatientMatch[]>("search_patients", { query });
  }
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return demoPatients.filter((p) => p.name.toLowerCase().includes(q) || p.phone.includes(q));
}

export async function createAppointment(input: NewAppointment): Promise<Appointment> {
  if (inTauri()) {
    const raw = await call<RawAppointment>("create_appointment", { request: input });
    return fromRaw(raw);
  }
  const patient = demoPatients.find((p) => p.patNum === input.patNum);
  if (!patient) throw new Error("Choose a patient before scheduling.");
  const rows = demoCache?.rows ?? [];
  const end = addMinutes(input.start, input.lengthMin);
  const clash = rows.find(
    (row) =>
      row.operatory === input.operatoryId &&
      row.start < end &&
      input.start < row.end,
  );
  if (clash) {
    throw new Error(`That time overlaps ${clash.patient} at ${clash.start.slice(11, 16)}. Choose another time or operatory.`);
  }
  const created: Appointment = {
    id: String(Date.now()),
    patient: patient.name,
    patNum: patient.patNum,
    start: input.start,
    end,
    lengthMin: input.lengthMin,
    operatory: input.operatoryId,
    status: "Scheduled",
    notes: input.notes,
  };
  if (demoCache) demoCache.rows = [...demoCache.rows, created];
  return created;
}

export type WaitlistCard = {
  aptNum: number;
  patNum: number;
  patient: string;
  lengthMin: number;
  operatoryId: string;
  status: string;
  notes: string;
};

export async function listWaitlist(): Promise<WaitlistCard[]> {
  if (inTauri()) {
    const rows = await call<RawAppointment[]>("list_waitlist");
    return rows.map((raw) => ({
      aptNum: raw.aptNum,
      patNum: raw.patNum,
      patient: raw.patient,
      lengthMin: raw.lengthMin,
      operatoryId: raw.operatoryId,
      status: raw.status,
      notes: raw.notes,
    }));
  }
  return [];
}

export async function scheduleWaitlist(input: {
  aptNum: number;
  date: string;
  startMin: number;
  operatoryId: string;
  providerId: string;
}): Promise<Appointment> {
  if (inTauri()) {
    const raw = await call<RawAppointment>("schedule_waitlist", { request: input });
    return fromRaw(raw);
  }
  throw new Error("Scheduling from the pin board needs the desktop app.");
}

export async function removeWaitlist(aptNum: number): Promise<void> {
  if (inTauri()) {
    await call<void>("remove_waitlist", { aptNum });
    return;
  }
  throw new Error("Removing pin-board cards needs the desktop app.");
}

export type FamilyAccess = {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  correctionHistory: boolean;
};

export type FamilyRow = {
  patNum: number;
  lName: string;
  fName: string;
  birthDate: string;
  phone: string;
  provider: string;
  patStatus: number;
};

export type PatientDetail = {
  patNum: number;
  lName: string;
  fName: string;
  middleI: string;
  title: string;
  birthDate: string;
  gender: number;
  homePhone: string;
  wirelessPhone: string;
  email: string;
  address: string;
  address2: string;
  city: string;
  state: string;
  zip: string;
  patStatus: number;
  primaryProviderId: string;
  chartNumber: string;
};

export type PatientInput = PatientDetail & { reason: string };

const demoFamilyAccess: FamilyAccess = {
  canCreate: true,
  canEdit: true,
  canDelete: true,
  correctionHistory: true,
};

export async function getFamilyAccess(): Promise<FamilyAccess> {
  if (inTauri()) {
    return call<FamilyAccess>("family_access");
  }
  return demoFamilyAccess;
}

export async function listFamily(query: string): Promise<FamilyRow[]> {
  if (inTauri()) {
    return call<FamilyRow[]>("list_family", { query });
  }
  const q = query.trim().toLowerCase();
  return demoPatients
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.phone.includes(q))
    .map((p) => {
      const [lName, fName = ""] = p.name.split(", ");
      return {
        patNum: p.patNum,
        lName,
        fName,
        birthDate: p.birthDate,
        phone: p.phone,
        provider: "DOC1",
        patStatus: 0,
      };
    });
}

export async function getPatient(patNum: number): Promise<PatientDetail> {
  if (inTauri()) {
    return call<PatientDetail>("get_patient", { patNum });
  }
  const [lName, fName = ""] = (demoPatients.find((p) => p.patNum === patNum)?.name ?? ", ").split(", ");
  return {
    patNum,
    lName,
    fName,
    middleI: "",
    title: "",
    birthDate: demoPatients.find((p) => p.patNum === patNum)?.birthDate ?? "",
    gender: 2,
    homePhone: demoPatients.find((p) => p.patNum === patNum)?.phone ?? "",
    wirelessPhone: "",
    email: "",
    address: "",
    address2: "",
    city: "",
    state: "",
    zip: "",
    patStatus: 0,
    primaryProviderId: "1",
    chartNumber: "",
  };
}

export async function savePatient(input: PatientInput): Promise<PatientDetail> {
  if (inTauri()) {
    return call<PatientDetail>("save_patient", { request: input });
  }
  throw new Error("Saving patients needs the desktop app. The browser preview is read-only.");
}

export async function deletePatient(patNum: number): Promise<void> {
  if (inTauri()) {
    await call<void>("delete_patient", { patNum });
    return;
  }
  throw new Error("Deleting patients needs the desktop app.");
}

export function toDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
