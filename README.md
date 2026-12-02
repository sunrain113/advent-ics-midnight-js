# advent-ics-midnight-js

Tiny, zero-dependency vanilla JavaScript utilities for:
1. **Timezone-safe local-midnight door unlocks** (`parseIsoDate`, `computeDoorUnlockState`) with automatic past-date catch-up when a countdown starts mid-month or spans year boundaries.
2. **RFC 5545 `.ics` daily reminder generation** (`escapeIcsText`, `foldIcsLine`, `buildDailyAdventIcs`) with CRLF line endings, UTF-8-safe 75-octet line folding, and morning `VALARM` triggers compatible with Apple Calendar, Google Calendar, and Outlook.

## Used in Production

Extracted from the core browser utilities powering **[Calendrier Avent en Ligne](https://calendrieraventenligne.com/)** — a free, no-signup French online Advent calendar & countdown studio.

Related guides & comparisons:
- [Comparatif des outils de calendrier de l'Avent en ligne (2026)](https://calendrieraventenligne.com/comparatif)
- [Calendrier de l'Avent digital entreprise & équipe](https://calendrieraventenligne.com/entreprise)
- [Guide de création sur mobile iPhone / Android et PC](https://calendrieraventenligne.com/comment-creer)

## Usage

```js
const {
  computeDoorUnlockState,
  buildDailyAdventIcs,
} = require('./index.js');

// 1. Check which doors are open right now in the recipient's local timezone
const doors = computeDoorUnlockState({
  startDate: '2026-12-01',
  count: 24,
  now: new Date(),
});

// 2. Generate a downloadable RFC 5545 .ics daily reminder calendar
const icsContent = buildDailyAdventIcs({
  title: '24 douceurs de décembre',
  url: 'https://calendrieraventenligne.com/',
  startDate: '2026-12-01',
  count: 24,
  alarmHour: 9,
});
```

## Run Tests

```bash
node test.js
```

Verifies local-midnight boundary transitions (`23:59:59` vs `00:00:00`), mid-December catch-up unlocking, Dec-to-Jan year rollovers, custom `7`/`12`/`24`/`25` counts, RFC 5545 text escaping + UTF-8 octet folding + `CRLF` line endings, and invalid date rejection.

## License

MIT
