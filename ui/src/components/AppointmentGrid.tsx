import { useLayoutEffect, useRef, useState } from "react";
import { DayPilot, DayPilotCalendar } from "@daypilot/daypilot-lite-react";
import { statusColor } from "../data/demo";
import type { Appointment, Operatory } from "../data/demo";

type Props = {
  date: Date;
  operatories: Operatory[];
  appointments: Appointment[];
  canEdit: boolean;
  onMove: (apt: Appointment, start: string, lengthMin: number, operatoryId: string) => void;
  onOpen: (apt: Appointment) => void;
  onSlot: (start: DayPilot.Date, operatoryId: string) => void;
};

const toIso = (d: DayPilot.Date) => d.toString("yyyy-MM-ddTHH:mm:ss");

export function AppointmentGrid({ date, operatories, appointments, canEdit, onMove, onOpen, onSlot }: Props) {
  const startDate = new DayPilot.Date(date).toString("yyyy-MM-dd");
  const hostRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(480);

  // DayPilot needs an explicit pixel height to scroll inside its own grid.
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
    backColor: statusColor(apt.status),
    borderColor: apt.isAsap ? "#b8741a" : "#5a6a78",
    fontColor: "#000",
  }));

  const find = (id: DayPilot.EventId) => appointments.find((a) => a.id === String(id));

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
        eventMoveHandling={canEdit ? "Update" : "Disabled"}
        eventResizeHandling={canEdit ? "Update" : "Disabled"}
        timeRangeSelectedHandling="Enabled"
        onEventMoved={(args) => {
          const apt = find(args.e.id());
          if (!apt) return;
          const minutes = Math.round((args.newEnd.getTime() - args.newStart.getTime()) / 60_000);
          onMove(apt, toIso(args.newStart), minutes, String(args.newResource));
        }}
        onEventResized={(args) => {
          const apt = find(args.e.id());
          if (!apt) return;
          const minutes = Math.round((args.newEnd.getTime() - args.newStart.getTime()) / 60_000);
          onMove(apt, toIso(args.newStart), minutes, apt.operatory);
        }}
        onEventClicked={(args) => {
          const apt = find(args.e.id());
          if (apt) onOpen(apt);
        }}
        onTimeRangeSelected={(args) => {
          if (!canEdit) return;
          onSlot(args.start, String(args.resource));
        }}
      />
    </div>
  );
}
