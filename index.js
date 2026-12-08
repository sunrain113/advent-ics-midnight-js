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

/**
 * Synchronous pre-check for paid actions when an app splits local free credits
 * from server-verified purchased credits. Avoids making zero-balance guests wait
 * for a slow HTTP 401/402 round-trip while gracefully deferring to server
 * validation if session hydration has not completed yet.
 *
 * @param {object} [options]
 * @param {boolean} [options.meLoaded=true] - Whether the server credit balance is hydrated.
 * @param {number} [options.paidCredits=0] - Current server-verified paid credit balance.
 * @param {number} [options.cost=0] - Required paid credit cost for the action.
 * @returns {{allowed: boolean, reason: 'ok' | 'pending_hydration' | 'not_enough_credits', missing: number}}
 */
function canStartPaidAction({ meLoaded = true, paidCredits = 0, cost = 0 } = {}) {
  const numericCost = Number(cost);
  if (!Number.isFinite(numericCost) || numericCost < 0) {
    throw new RangeError(`Expected non-negative finite cost, got "${cost}"`);
  }
  if (!meLoaded) {
    return { allowed: true, reason: 'pending_hydration', missing: 0 };
  }
  const numericBalance = Number.isFinite(Number(paidCredits)) ? Number(paidCredits) : 0;
  if (numericBalance < numericCost) {
    return {
      allowed: false,
      reason: 'not_enough_credits',
      missing: Math.max(0, numericCost - numericBalance),
    };
  }
  return { allowed: true, reason: 'ok', missing: 0 };
}

/**
 * Attach a delegated capture-phase `<audio>` playback mutex to a root container.
 * Because HTMLMediaElement `play` events do not bubble, capture phase (`true`)
 * is required so playing any audio preview automatically pauses sibling players.
 *
 * @param {{addEventListener: Function, removeEventListener?: Function, querySelectorAll: Function}} root
 * @returns {() => void} Detach function that removes the capture listener.
 */
function attachAudioMutex(root) {
  if (!root || typeof root.addEventListener !== 'function' || typeof root.querySelectorAll !== 'function') {
    throw new TypeError('Expected a DOM container implementing addEventListener and querySelectorAll');
  }
  const onPlay = (event) => {
    const target = event && event.target;
    if (!target || String(target.tagName || '').toUpperCase() !== 'AUDIO') {
      return;
    }
    const players = root.querySelectorAll('audio');
    for (const audioEl of players) {
      if (audioEl !== target && typeof audioEl.pause === 'function') {
        try {
          audioEl.pause();
        } catch (_) {
          // Ignore media pause errors on detached or uninitialized nodes.
        }
      }
    }
  };
  root.addEventListener('play', onPlay, true);
  return function detachAudioMutex() {
    if (typeof root.removeEventListener === 'function') {
      root.removeEventListener('play', onPlay, true);
    }
  };
}

/**
 * Solve a Secret Santa (no-self-draw) derangement under symmetric exclusion pairs.
 * Runs a fast Fisher-Yates pass first and falls back to constraint backtracking for tight graphs.
 *
 * @param {string[]} names - Distinct participant names (>= 2).
 * @param {Array<[string, string]>} [exclusions=[]] - Symmetric forbidden giver/receiver pairs.
 * @param {() => number} [rng=Math.random] - Uniform [0, 1) random generator.
 * @returns {Array<{giver: string, receiver: string}>}
 */
function solveSecretSantaDraw(names, exclusions = [], rng = Math.random) {
  if (!Array.isArray(names)) {
    throw new TypeError('Expected names to be an array of participant strings');
  }
  if (typeof rng !== 'function') {
    throw new TypeError('Expected rng to be a function');
  }
  const cleanNames = names.map((n) => String(n ?? '').trim()).filter(Boolean);
  const lowerSeen = new Set();
  for (const name of cleanNames) {
    const key = name.toLowerCase();
    if (lowerSeen.has(key)) {
      throw new RangeError(`Duplicate participant name: "${name}"`);
    }
    lowerSeen.add(key);
  }
  const n = cleanNames.length;
  if (n < 2) {
    throw new RangeError(`Need at least 2 distinct participants for Secret Santa, got ${n}`);
  }

  const blocked = new Set();
  if (Array.isArray(exclusions)) {
    for (const pair of exclusions) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const a = String(pair[0] ?? '').trim();
      const b = String(pair[1] ?? '').trim();
      if (a && b && a !== b) {
        blocked.add(`${a}\0${b}`);
        blocked.add(`${b}\0${a}`);
      }
    }
  }

  for (let attempt = 0; attempt < 500; attempt++) {
    const receivers = cleanNames.slice();
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = receivers[i];
      receivers[i] = receivers[j];
      receivers[j] = tmp;
    }
    let valid = true;
    for (let k = 0; k < n; k++) {
      if (cleanNames[k] === receivers[k] || blocked.has(`${cleanNames[k]}\0${receivers[k]}`)) {
        valid = false;
        break;
      }
    }
    if (valid) {
      return cleanNames.map((giver, idx) => ({ giver, receiver: receivers[idx] }));
    }
  }

  // Sort most-constrained givers first so backtracking resolves tight bipartite graphs quickly
  const order = cleanNames
    .map((giver) => ({
      giver,
      options: cleanNames.filter((r) => r !== giver && !blocked.has(`${giver}\0${r}`)),
    }))
    .sort((a, b) => a.options.length - b.options.length)
    .map((entry) => entry.giver);

  const used = new Set();
  const assignments = new Array(n);

  function backtrack(pos) {
    if (pos === n) return true;
    const giver = order[pos];
    const candidates = cleanNames.filter((c) => !used.has(c) && c !== giver && !blocked.has(`${giver}\0${c}`));
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }
    for (const candidate of candidates) {
      used.add(candidate);
      assignments[pos] = candidate;
      if (backtrack(pos + 1)) return true;
      used.delete(candidate);
    }
    return false;
  }

  if (!backtrack(0)) {
    throw new Error('Unsatisfiable Secret Santa constraints: no valid assignment exists for these exclusions');
  }

  const byGiver = new Map();
  for (let i = 0; i < n; i++) {
    byGiver.set(order[i], assignments[i]);
  }
  return cleanNames.map((giver) => ({ giver, receiver: byGiver.get(giver) }));
}

/**
 * Encode any JSON-serializable payload as a UTF-8 URL-safe Base64 token (zero database needed).
 * Preserves accented French strings such as `Chloé`, `Noël`, `Cœur`.
 *
 * @param {unknown} payload
 * @returns {string}
 */
function encodeCapabilityToken(payload) {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  if (typeof btoa === 'function') {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  return Buffer.from(bytes).toString('base64url');
}

/**
 * Decode a URL-safe UTF-8 Base64 capability token created by `encodeCapabilityToken`.
 *
 * @param {string} token
 * @returns {unknown}
 */
function decodeCapabilityToken(token) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new TypeError('Expected non-empty capability token string');
  }
  let base64 = token.trim().replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  let bytes;
  if (typeof atob === 'function') {
    const bin = atob(base64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
  } else {
    bytes = new Uint8Array(Buffer.from(base64, 'base64'));
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

/**
 * Yield control back to the browser main thread using `scheduler.yield()` when available,
 * with a `setTimeout(..., 0)` fallback for INP-safe Canvas PNG / QR generation.
 *
 * @returns {Promise<void>}
 */
function yieldToMain() {
  if (typeof globalThis !== 'undefined' && globalThis.scheduler && typeof globalThis.scheduler.yield === 'function') {
    return globalThis.scheduler.yield();
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

module.exports = {
  parseIsoDate,
  formatLocalIsoDate,
  computeDoorUnlockState,
  escapeIcsText,
  foldIcsLine,
  buildDailyAdventIcs,
  canStartPaidAction,
  attachAudioMutex,
  solveSecretSantaDraw,
  encodeCapabilityToken,
  decodeCapabilityToken,
  yieldToMain,
};
