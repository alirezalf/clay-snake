import { useState, useEffect, useCallback } from "react";
import {
  CalendarDays,
  Clock,
  Plus,
  X,
  Trash2,
  Timer,
  CheckCircle2,
} from "lucide-react";

interface Booking {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  duration: number; // minutes
  notes: string;
  createdAt: number;
}

const STORAGE_KEY = "clay-snake-bookings";
const DURATION_OPTIONS = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 45, label: "45 min" },
  { value: 60, label: "1 hour" },
  { value: 90, label: "1.5 hours" },
  { value: 120, label: "2 hours" },
];

function loadBookings(): Booking[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveBookings(bookings: Booking[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
  } catch {
    // ignore
  }
}

function formatDisplayDate(dateStr: string, timeStr: string): string {
  const d = new Date(`${dateStr}T${timeStr}`);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatDisplayTime(timeStr: string): string {
  const [h, m] = timeStr.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

function formatDuration(mins: number): string {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export default function BookSession() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [form, setForm] = useState({
    title: "",
    date: new Date().toISOString().split("T")[0],
    time: "18:00",
    duration: 30,
    notes: "",
  });

  useEffect(() => {
    setBookings(loadBookings());
  }, []);

  const addBooking = useCallback(() => {
    if (!form.date || !form.time) return;
    const booking: Booking = {
      id: crypto.randomUUID(),
      title: form.title || "Play Session",
      date: form.date,
      time: form.time,
      duration: form.duration,
      notes: form.notes,
      createdAt: Date.now(),
    };
    const updated = [...bookings, booking].sort((a, b) => {
      const da = new Date(`${a.date}T${a.time}`);
      const db = new Date(`${b.date}T${b.time}`);
      return da.getTime() - db.getTime();
    });
    setBookings(updated);
    saveBookings(updated);
    setShowForm(false);
    setShowSuccess(true);
    setForm({
      title: "",
      date: new Date().toISOString().split("T")[0],
      time: "18:00",
      duration: 30,
      notes: "",
    });
    setTimeout(() => setShowSuccess(false), 2500);
  }, [form, bookings]);

  const removeBooking = useCallback(
    (id: string) => {
      const updated = bookings.filter((b) => b.id !== id);
      setBookings(updated);
      saveBookings(updated);
    },
    [bookings]
  );

  // Separate upcoming vs past
  const now = new Date();
  const upcoming = bookings.filter((b) => {
    const dt = new Date(`${b.date}T${b.time}`);
    return dt.getTime() >= now.getTime();
  });
  const past = bookings.filter((b) => {
    const dt = new Date(`${b.date}T${b.time}`);
    return dt.getTime() < now.getTime();
  });

  return (
    <div className="w-full">
      {/* Success toast */}
      {showSuccess && (
        <div className="clay-flat bg-primary/10 border border-primary/20 px-5 py-3 mb-5 flex items-center gap-3 text-sm font-medium text-primary animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="size-4 shrink-0" />
          Session scheduled successfully.
        </div>
      )}

      {/* Header + New Booking */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-accent/12 flex items-center justify-center">
            <CalendarDays className="size-4.5 text-accent" />
          </div>
          <div>
            <h2 className="text-base font-bold leading-tight">Schedule</h2>
            <p className="text-xs text-muted-foreground">
              {upcoming.length === 0
                ? "No upcoming sessions"
                : `${upcoming.length} upcoming`}
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="clay bg-primary text-primary-foreground px-4 py-2 rounded-xl text-sm font-semibold
                     hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center gap-1.5"
        >
          {showForm ? (
            <>
              <X className="size-3.5" /> Cancel
            </>
          ) : (
            <>
              <Plus className="size-3.5" /> New
            </>
          )}
        </button>
      </div>

      {/* Booking Form */}
      {showForm && (
        <div className="clay bg-card p-5 mb-5">
          <h3 className="text-sm font-bold mb-4">Schedule a Session</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Title */}
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Session Name
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) =>
                  setForm((f) => ({ ...f, title: e.target.value }))
                }
                placeholder="e.g. Morning warm-up"
                className="clay-inset bg-muted w-full px-4 py-2.5 rounded-xl text-sm text-foreground
                           placeholder:text-muted-foreground/60 outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* Date */}
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Date
              </label>
              <input
                type="date"
                value={form.date}
                onChange={(e) =>
                  setForm((f) => ({ ...f, date: e.target.value }))
                }
                className="clay-inset bg-muted w-full px-4 py-2.5 rounded-xl text-sm text-foreground
                           outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* Time */}
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Time
              </label>
              <input
                type="time"
                value={form.time}
                onChange={(e) =>
                  setForm((f) => ({ ...f, time: e.target.value }))
                }
                className="clay-inset bg-muted w-full px-4 py-2.5 rounded-xl text-sm text-foreground
                           outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* Duration */}
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Duration
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setForm((f) => ({ ...f, duration: opt.value }))}
                    className={`clay-flat px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      form.duration === opt.value
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Notes
              </label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, notes: e.target.value }))
                }
                placeholder="Optional"
                className="clay-inset bg-muted w-full px-4 py-2.5 rounded-xl text-sm text-foreground
                           placeholder:text-muted-foreground/60 outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <div className="flex justify-end mt-5">
            <button
              onClick={addBooking}
              className="clay bg-primary text-primary-foreground px-6 py-2.5 rounded-xl text-sm font-semibold
                         hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            >
              Schedule Session
            </button>
          </div>
        </div>
      )}

      {/* Upcoming Sessions */}
      {upcoming.length > 0 && (
        <div className="space-y-2.5 mb-6">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Upcoming
          </p>
          {upcoming.map((b) => (
            <div
              key={b.id}
              className="clay-flat bg-card px-5 py-3.5 flex items-center gap-4 group"
            >
              <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <Clock className="size-4.5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold truncate">{b.title}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDisplayDate(b.date, b.time)} at{" "}
                  {formatDisplayTime(b.time)} · {formatDuration(b.duration)}
                  {b.notes ? ` · ${b.notes}` : ""}
                </p>
              </div>
              <button
                onClick={() => removeBooking(b.id)}
                className="size-8 rounded-lg flex items-center justify-center text-muted-foreground/50
                           hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer
                           opacity-0 group-hover:opacity-100"
                aria-label="Remove session"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Past Sessions */}
      {past.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Past
          </p>
          {past.map((b) => (
            <div
              key={b.id}
              className="clay-flat bg-card/60 px-5 py-3 flex items-center gap-4 opacity-60"
            >
              <div className="size-9 rounded-xl bg-muted flex items-center justify-center shrink-0">
                <Timer className="size-4 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{b.title}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDisplayDate(b.date, b.time)} at{" "}
                  {formatDisplayTime(b.time)} · {formatDuration(b.duration)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {bookings.length === 0 && !showForm && (
        <div className="clay-inset bg-muted/50 px-6 py-10 text-center">
          <CalendarDays className="size-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground mb-1">
            No sessions scheduled yet.
          </p>
          <p className="text-xs text-muted-foreground/70">
            Create a session to plan your next play time.
          </p>
        </div>
      )}
    </div>
  );
}
