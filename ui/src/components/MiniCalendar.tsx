import { useMemo, useState } from "react";

type Props = {
  selected: Date;
  onSelect: (d: Date) => void;
  markedDays?: Set<string>;
};

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function MiniCalendar({ selected, onSelect, markedDays }: Props) {
  const [viewMonth, setViewMonth] = useState(
    () => new Date(selected.getFullYear(), selected.getMonth(), 1),
  );
  const today = new Date();

  const cells = useMemo(() => {
    const first = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [viewMonth]);

  const monthLabel = viewMonth.toLocaleString(undefined, { month: "long", year: "numeric" });

  return (
    <div className="mini-cal">
      <div className="mini-cal-head">
        <button className="btn-small" onClick={() => setViewMonth(addMonths(viewMonth, -1))} aria-label="Previous month">
          ‹
        </button>
        <span className="mini-cal-title">{monthLabel}</span>
        <button className="btn-small" onClick={() => setViewMonth(addMonths(viewMonth, 1))} aria-label="Next month">
          ›
        </button>
      </div>
      <div className="mini-cal-grid">
        {WEEKDAYS.map((w, i) => (
          <div key={`w${i}`} className="mini-cal-weekday">
            {w}
          </div>
        ))}
        {cells.map((d) => {
          const outside = d.getMonth() !== viewMonth.getMonth();
          const isSelected = key(d) === key(selected);
          const isToday = key(d) === key(today);
          const marked = markedDays?.has(key(d));
          const classes = [
            "mini-cal-day",
            outside ? "is-outside" : "",
            isToday ? "is-today" : "",
            isSelected ? "is-selected" : "",
            marked ? "is-marked" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button key={key(d)} className={classes} onClick={() => onSelect(d)} aria-pressed={isSelected}>
              {d.getDate()}
            </button>
          );
        })}
      </div>
      <button className="btn-today" onClick={() => onSelect(new Date())}>
        Today
      </button>
    </div>
  );
}

function addMonths(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}
