'use strict';

/**
 * Parse an ISO calendar date string (YYYY-MM-DD) into a local-timezone Date at 00:00:00.
 * Avoids JS `new Date("YYYY-MM-DD")` UTC-midnight parsing shifts across timezones.
 *
 * @param {string} iso - Date string in YYYY-MM-DD format.
 * @returns {Date} Local midnight Date object.
 */
function parseIsoDate(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new RangeError(`Expected YYYY-MM-DD date string, got "${iso}"`);
  }
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    throw new RangeError(`Invalid calendar date: "${iso}"`);
  }
  return dt;
}

/**
 * Format a Date object into YYYY-MM-DD using local calendar fields.
 *
 * @param {Date} dt - Valid Date instance.
 * @returns {string}
 */
function formatLocalIsoDate(dt) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

/**
 * Compute unlock states for an interactive Advent / countdown calendar using the
 * viewer's local midnight boundary, including automatic catch-up unlocking for past days.
 *
 * @param {object} [options]
 * @param {string} [options.startDate='2026-12-01'] - Start date in YYYY-MM-DD.
 * @param {number} [options.count=24] - Total number of doors (e.g. 7, 12, 24, 25).
 * @param {Date} [options.now=new Date()] - Reference local timestamp.
 * @returns {Array<{dayIndex: number, dayNumber: number, dateIso: string, unlockDate: Date, isUnlocked: boolean, isToday: boolean, isPastCatchup: boolean}>}
 */
function computeDoorUnlockState({ startDate = '2026-12-01', count = 24, now = new Date() } = {}) {
  if (!Number.isInteger(count) || count < 1 || count > 366) {
    throw new RangeError(`Expected door count between 1 and 366, got ${count}`);
  }
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new RangeError('Expected valid Date for options.now');
  }

  const start = parseIsoDate(startDate);
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const todayMs = todayLocal.getTime();
  const doors = [];

  for (let i = 0; i < count; i++) {
    const unlockDate = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 0, 0, 0, 0);
    const unlockMs = unlockDate.getTime();
    const isUnlocked = todayMs >= unlockMs;
    const isToday = todayMs === unlockMs;
    doors.push({
      dayIndex: i,
      dayNumber: i + 1,
      dateIso: formatLocalIsoDate(unlockDate),
      unlockDate,
      isUnlocked,
      isToday,
      isPastCatchup: isUnlocked && !isToday,
    });
  }

  return doors;
}

/**
 * Escape special characters per RFC 5545 Section 3.3.11 (TEXT values).
 *
 * @param {unknown} text
 * @returns {string}
 */
function escapeIcsText(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/**
 * Fold a single iCalendar content line to <= 75 UTF-8 octets using CRLF + single space,
 * without splitting multi-byte UTF-8 code points.
 *
 * @param {string} line
 * @param {number} [maxOctets=75]
 * @returns {string}
 */
function foldIcsLine(line, maxOctets = 75) {
  if (Buffer.byteLength(line, 'utf8') <= maxOctets) {
    return line;
  }
  const chunks = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    const limit = chunks.length === 0 ? maxOctets : maxOctets - 1;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join('\r\n ');
}

/**
 * Build an RFC 5545 .ics calendar payload containing one VEVENT + VALARM reminder per day.
 *
 * @param {object} [options]
 * @param {string} [options.title="Calendrier de l'Avent"] - Calendar display title.
 * @param {string} [options.url=''] - Optional target URL included in DESCRIPTION and URL property.
 * @param {string} [options.startDate='2026-12-01'] - Start date in YYYY-MM-DD.
 * @param {number} [options.count=24] - Number of daily reminder events.
 * @param {number} [options.alarmHour=9] - Hour offset (0-23) for local morning VALARM trigger.
 * @param {string} [options.prodId='-//Calendrier Avent en Ligne//Advent ICS//FR'] - Custom PRODID.
 * @returns {string} Valid RFC 5545 .ics text with CRLF line endings.
 */
function buildDailyAdventIcs({
  title = "Calendrier de l'Avent",
  url = '',
  startDate = '2026-12-01',
  count = 24,
  alarmHour = 9,
  prodId = '-//Calendrier Avent en Ligne//Advent ICS//FR',
} = {}) {
  const doors = computeDoorUnlockState({ startDate, count });
  const pad = (n) => String(n).padStart(2, '0');
  const clampedHour = Math.max(0, Math.min(23, Math.trunc(Number(alarmHour) || 9)));
  const hh = pad(clampedHour);
  const safeUrl = String(url ?? '').trim();

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    foldIcsLine(`PRODID:${prodId}`),
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const door of doors) {
    const ymd = door.dateIso.replace(/-/g, '');
    const summary = escapeIcsText(`${title} — Jour ${door.dayNumber}`);
    const desc = safeUrl
      ? escapeIcsText(`Ouvrir la case ${door.dayNumber} : ${safeUrl}`)
      : escapeIcsText(`Ouvrir la case ${door.dayNumber}`);

    lines.push(
      'BEGIN:VEVENT',
      foldIcsLine(`UID:advent-day-${door.dayNumber}-${ymd}@calendrieraventenligne.com`),
      `DTSTART;VALUE=DATE:${ymd}`,
      foldIcsLine(`SUMMARY:${summary}`),
      foldIcsLine(`DESCRIPTION:${desc}`),
    );
    if (safeUrl) {
      lines.push(foldIcsLine(`URL:${safeUrl}`));
    }
    lines.push(
      'BEGIN:VALARM',
      `TRIGGER;VALUE=DURATION:PT${hh}H`,
      'ACTION:DISPLAY',
      foldIcsLine(`DESCRIPTION:${summary}`),
      'END:VALARM',
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

module.exports = {
  parseIsoDate,
  formatLocalIsoDate,
  computeDoorUnlockState,
  escapeIcsText,
  foldIcsLine,
  buildDailyAdventIcs,
};
