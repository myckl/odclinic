import { useLayoutEffect, useRef, useState } from "react";
import { DayPilot, DayPilotCalendar } from "@daypilot/daypilot-lite-react";
import { statusColors } from "../data/demo";
import type { Appointment, Operatory } from "../data/demo";

type Props = {
  date: Date;
  operatories: Operatory[];
  appointments: Appointment[];
  onChange: (next: Appointment[]) => void;
  onOpen: (apt: Appointment) => void;
};

const toIso = (d: DayPilot.Date) => d.toString("yyyy-MM-ddTHH:mm:ss");

export function AppointmentGrid({ date, operatories, appointments, onChange, onOpen }: Props) {
  const startDate = new DayPilot.Date(date).toString("yyyy-MM-dd");
  const hostRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(480);

  // DayPilot needs an explicit pixel height to scroll inside its own grid.
  // Measure the available space so the grid never pushes the status bar off
  // screen.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => setHeight(Math.max(240, host.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const events = appointments.map((apt) => ({
    id: apt.id,
    text: apt.patient,
    start: apt.start,
    end: apt.end,
    resource: apt.operatory,
    backColor: statusColors[apt.status],
    borderColor: "#5a6a78",
    fontColor: "#000",
  }));

  const updateEvent = (id: string, start: DayPilot.Date, end: DayPilot.Date, resource?: string) => {
    onChange(
      appointments.map((apt) =>
        apt.id === id
          ? { ...apt, start: toIso(start), end: toIso(end), operatory: resource ?? apt.operatory }
          : apt,
      ),
    );
  };

  return (
    <div className="appt-grid" ref={hostRef}>
      <DayPilotCalendar
        startDate={startDate}
        viewType="Resources"
        columns={operatories.map((op) => ({ id: op.id, name: `${op.name} (${op.abbr})` }))}
        events={events}
        cellDuration={10}
        cellHeight={16}
        headerHeight={34}
        height={height}
        businessBeginsHour={7}
        businessEndsHour={17}
        timeFormat="Clock12Hours"
        eventMoveHandling="Update"
        eventResizeHandling="Update"
        timeRangeSelectedHandling="Enabled"
        onEventMoved={(args) =>
          updateEvent(String(args.e.id()), args.newStart, args.newEnd, String(args.newResource))
        }
        onEventResized={(args) => updateEvent(String(args.e.id()), args.newStart, args.newEnd)}
        onEventClicked={(args) => {
          const apt = appointments.find((a) => a.id === String(args.e.id()));
          if (apt) onOpen(apt);
        }}
      />
    </div>
  );
}
