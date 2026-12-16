export interface DoorUnlockOptions {
  startDate?: string;
  count?: number;
  now?: Date;
}

export interface DoorUnlockState {
  dayIndex: number;
  dayNumber: number;
  dateIso: string;
  unlockDate: Date;
  isUnlocked: boolean;
  isToday: boolean;
  isPastCatchup: boolean;
}

export interface DailyAdventIcsOptions {
  title?: string;
  url?: string;
  startDate?: string;
  count?: number;
  alarmHour?: number;
  prodId?: string;
}

export interface CanStartPaidActionOptions {
  meLoaded?: boolean;
  paidCredits?: number;
  cost?: number;
}

export interface CanStartPaidActionResult {
  allowed: boolean;
  reason: 'ok' | 'pending_hydration' | 'not_enough_credits';
  missing: number;
}

export interface AudioMutexRoot {
  addEventListener: (type: string, listener: (event: unknown) => void, capture?: boolean) => void;
  removeEventListener?: (type: string, listener: (event: unknown) => void, capture?: boolean) => void;
  querySelectorAll: (selector: string) => Iterable<{ tagName?: string; pause?: () => void }>;
}

export interface SecretSantaAssignment {
  giver: string;
  receiver: string;
}

/** Parse an ISO calendar date string (YYYY-MM-DD) into a local-timezone Date at 00:00:00. */
export function parseIsoDate(iso: string): Date;

/** Format a Date object into YYYY-MM-DD using local calendar fields. */
export function formatLocalIsoDate(dt: Date): string;

/** Compute unlock states for an Advent / countdown calendar at the viewer's local midnight. */
export function computeDoorUnlockState(options?: DoorUnlockOptions): DoorUnlockState[];

/** Escape special characters per RFC 5545 Section 3.3.11 (TEXT values). */
export function escapeIcsText(text: unknown): string;

/** Fold a single iCalendar content line to <= 75 UTF-8 octets using CRLF + single space. */
export function foldIcsLine(line: string, maxOctets?: number): string;

/** Build an RFC 5545 .ics calendar payload containing one VEVENT + VALARM reminder per day. */
export function buildDailyAdventIcs(options?: DailyAdventIcsOptions): string;

/** Synchronous pre-check for paid actions splitting local free credits from server paid credits. */
export function canStartPaidAction(options?: CanStartPaidActionOptions): CanStartPaidActionResult;

/** Attach a delegated capture-phase <audio> playback mutex to a root container. */
export function attachAudioMutex(root: AudioMutexRoot): () => void;

/** Solve a Secret Santa (no-self-draw) derangement under symmetric exclusion pairs. */
export function solveSecretSantaDraw(
  names: string[],
  exclusions?: Array<[string, string]>,
  rng?: () => number,
): SecretSantaAssignment[];

/** Encode any JSON-serializable payload as a UTF-8 URL-safe Base64 token. */
export function encodeCapabilityToken(payload: unknown): string;

/** Decode a URL-safe UTF-8 Base64 capability token created by encodeCapabilityToken. */
export function decodeCapabilityToken(token: string): unknown;

/** Yield control back to the browser main thread using scheduler.yield() with setTimeout fallback. */
export function yieldToMain(): Promise<void>;
