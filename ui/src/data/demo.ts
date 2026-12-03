export type Operatory = {
  id: string;
  name: string;
  abbr: string;
};

/** One scheduled visit as the grid sees it. Times are local, `YYYY-MM-DDTHH:mm:ss`. */
export type Appointment = {
  id: string;
  patient: string;
  patNum: number;
  start: string;
  end: string;
  lengthMin: number;
  operatory: string;
  status: string;
  isAsap?: boolean;
  notes?: string;
};

export const demoOperatories: Operatory[] = [
  { id: "DOC1", name: "Dr. Brian Albert", abbr: "DOC1" },
  { id: "HYG2", name: "Dr. Sarah Lexington", abbr: "HYG2" },
  { id: "HYG1", name: "Doctor Overflow", abbr: "HYG1" },
  { id: "DOC2", name: "Tina", abbr: "DOC2" },
  { id: "BRU", name: "Bruce", abbr: "BRU" },
];

/** Block colours keyed by the status names the Rust bridge sends. */
export const statusColors: Record<string, string> = {
  Scheduled: "#cfe3f5",
  Complete: "#d4ebd7",
  Broken: "#f1d3d0",
  Planned: "#e2e4e4",
  ASAP: "#f6dcae",
  "Pin board": "#ececec",
};

export function statusColor(status: string): string {
  return statusColors[status] ?? "#dde3e8";
}

export function demoAppointments(day: Date): Appointment[] {
  const at = (h: number, m: number, lengthMin: number, id: string, patient: string, patNum: number, operatory: string, status: string) => {
    const start = new Date(day);
    start.setHours(h, m, 0, 0);
    const end = new Date(start.getTime() + lengthMin * 60_000);
    return {
      id,
      patient,
      patNum,
      start: toLocalIso(start),
      end: toLocalIso(end),
      lengthMin,
      operatory,
      status,
    } satisfies Appointment;
  };
  return [
    at(8, 0, 30, "1", "Allowed, Allen", 11, "DOC1", "Scheduled"),
    at(9, 20, 30, "2", "Allowed, Allen", 11, "DOC1", "Scheduled"),
    at(10, 0, 60, "3", "Smith, John", 15, "HYG2", "Planned"),
    at(13, 0, 45, "4", "Copay, Candi", 13, "HYG1", "Complete"),
    at(14, 30, 30, "5", "Medicaid, Marvin", 9, "DOC2", "Broken"),
  ];
}

export function toLocalIso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
