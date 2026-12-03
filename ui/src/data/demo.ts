export type Operatory = {
  id: string;
  name: string;
  abbr: string;
  color: string;
};

export type Appointment = {
  id: string;
  patient: string;
  patNum: number;
  start: string;
  end: string;
  operatory: string;
  status: "Scheduled" | "Complete" | "Broken" | "Planned";
  note?: string;
};

export const operatories: Operatory[] = [
  { id: "DOC1", name: "Dr. Brian Albert", abbr: "DOC1", color: "#0f6b6b" },
  { id: "HYG2", name: "Dr. Sarah Lexington", abbr: "HYG2", color: "#2f5f9e" },
  { id: "HYG1", name: "Doctor Overflow", abbr: "HYG1", color: "#6c4aa0" },
  { id: "DOC2", name: "Tina", abbr: "DOC2", color: "#a0602a" },
  { id: "BRU", name: "Bruce", abbr: "BRU", color: "#2f7a4d" },
];

export const statusColors: Record<Appointment["status"], string> = {
  Scheduled: "#cfe3f5",
  Complete: "#d4ebd7",
  Broken: "#f1d3d0",
  Planned: "#e2e4e4",
};

export function demoAppointments(day: Date): Appointment[] {
  const iso = (h: number, m: number) => {
    const d = new Date(day);
    d.setHours(h, m, 0, 0);
    return toLocalIso(d);
  };
  return [
    {
      id: "1",
      patient: "Allowed, Allen",
      patNum: 11,
      start: iso(8, 0),
      end: iso(8, 30),
      operatory: "DOC1",
      status: "Scheduled",
    },
    {
      id: "2",
      patient: "Allowed, Allen",
      patNum: 11,
      start: iso(9, 20),
      end: iso(9, 50),
      operatory: "DOC1",
      status: "Scheduled",
    },
    {
      id: "3",
      patient: "Smith, John",
      patNum: 15,
      start: iso(10, 0),
      end: iso(11, 0),
      operatory: "HYG2",
      status: "Planned",
    },
    {
      id: "4",
      patient: "Copay, Candi",
      patNum: 13,
      start: iso(13, 0),
      end: iso(13, 45),
      operatory: "HYG1",
      status: "Complete",
    },
    {
      id: "5",
      patient: "Medicaid, Marvin",
      patNum: 9,
      start: iso(14, 30),
      end: iso(15, 0),
      operatory: "DOC2",
      status: "Broken",
    },
  ];
}

export function toLocalIso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
