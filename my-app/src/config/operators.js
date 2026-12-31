// src/config/operators.js
// Edit this list whenever machine operators join, leave, or change.
export const MACHINE_OPERATORS = [
  "ANUJ",
  "SAURABH",
  "SACHIN",
  "PRADEEP",
  "MAJEED",
  "HIMANSHU",
  "BHUVAN",
  "ASHISH",
  "Janmejay",
  "Dinesh",
  "Nadeem",
  "Ram Kumar",
  "Bacchan"
];

// Helper to format PostgreSQL timestamps into local datetime-local input strings (YYYY-MM-DDTHH:mm)
export function toLocalDateTimeInput(dateValue) {
  const d = dateValue ? new Date(dateValue) : new Date();
  if (isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

// Helper to display DD/MM/YYYY hh:mm AM/PM
export function formatDateTimeDisplay(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return "—";
  const pad = (n) => String(n).padStart(2, "0");
  const datePart = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  const timePart = d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return `${datePart} • ${timePart}`;
}

// Helper to format minutes into readable "2h 15m" or "1d 4h"
export function formatMinutes(totalMins) {
  const mins = Number(totalMins) || 0;
  if (mins <= 0) return "0m";
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const remMins = mins % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (remMins > 0 || parts.length === 0) parts.push(`${remMins}m`);
  return parts.join(" ");
}