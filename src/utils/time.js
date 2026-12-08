export const CLASS_DURATION_MINUTES = 45;

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Given "HH:MM" or "HH:MM:SS", returns "HH:MM:SS" +45 mins.
 */
export function computeEndTime45(startTime) {
  if (!startTime || !/^\d{1,2}:\d{2}/.test(startTime)) return '';
  const [h, m] = startTime.split(':').map(Number);
  const total = h * 60 + m + CLASS_DURATION_MINUTES;
  if (total > 24 * 60) return '';
  const endH = Math.floor(total / 60);
  const endM = total % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}:00`;
}

/**
 * Formats "13:35:00" -> "01:35 PM".
 */
export function formatTime12h(timeStr) {
  if (!timeStr) return '--';
  const [rawH, rawM] = timeStr.split(':').map(Number);
  const suffix = rawH >= 12 ? 'PM' : 'AM';
  const h12 = rawH % 12 === 0 ? 12 : rawH % 12;
  return `${String(h12).padStart(2, '0')}:${String(rawM).padStart(2, '0')} ${suffix}`;
}

export function formatReadableDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
}

export function formatBookedDateTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d
    .toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
    .replace(/\b(am|pm)\b/gi, (m) => m.toUpperCase());
}

export function timeToMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

export function timesOverlap(startA, endA, startB, endB) {
  return (
    timeToMinutes(startA) < timeToMinutes(endB) &&
    timeToMinutes(endA) > timeToMinutes(startB)
  );
}

export function isPastSlot(dateStr, startTimeStr) {
  if (!dateStr || !startTimeStr) return false;
  const today = todayISO();
  if (dateStr < today) return true;
  if (dateStr > today) return false;
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  return timeToMinutes(startTimeStr) <= nowMins;
}
