# advent-ics-midnight-js

> **[📘 Read the Docs](https://advent-ics-midnight-js.readthedocs.io/en/latest/)** · **[🏛️ Zenodo DOI `10.5281/zenodo.25320159`](https://zenodo.org/records/25320159)** · **[🗄️ Internet Archive](https://archive.org/details/advent-ics-midnight-js-v1.2.1)** · **[📑 Figshare DOI `10.6084/m9.figshare.35489386`](https://figshare.com/articles/code/advent-ics-midnight-js_v1_2_1_Zero-Dependency_Secret_Santa_MRV_Solver_Floating-Time_ICS_Library_MIT_/35489386)** · **[📦 JSR Package](https://jsr.io/@sunrain113/advent-ics-midnight-js)** · **[🤗 Hugging Face Space](https://huggingface.co/spaces/jacksong113/secret-santa-ics-sandbox)** · **[🦊 GitLab Mirror](https://gitlab.com/szengning/advent-ics-midnight-js)** · **[🏔️ Codeberg Pages](https://jacksong.codeberg.page/advent-ics-midnight-js/)** · **[🧰 SourceForge](https://sourceforge.net/projects/advent-ics-midnight-js/)** · **[🌐 GitHub Pages Playground](https://sunrain113.github.io/advent-ics-midnight-js/)** · **[🎄 Calendrier Avent en Ligne](https://calendrieraventenligne.com/)** · **[🗂️ Carrd](https://jacksong113.carrd.co/)** · **[🔗 Beacons](https://beacons.ai/jacksong113)** <!-- TIER2_TOP_BAR -->

> **Live interactive demo:** [Zero-DB Secret Santa & Midnight `.ics` Playground](https://sunrain113.github.io/advent-ics-midnight-js/)

Tiny, zero-dependency vanilla JavaScript utilities for:
1. **Timezone-safe local-midnight door unlocks** (`parseIsoDate`, `computeDoorUnlockState`) with automatic past-date catch-up when a countdown starts mid-month or spans year boundaries.
2. **RFC 5545 `.ics` daily reminder generation** (`escapeIcsText`, `foldIcsLine`, `buildDailyAdventIcs`) with CRLF line endings, UTF-8-safe 75-octet line folding, and morning `VALARM` triggers compatible with Apple Calendar, Google Calendar, and Outlook.
3. **Split free/paid credit pre-check** (`canStartPaidAction`) so zero-balance guests see an instant explanation instead of waiting on a slow `401` round-trip.
4. **Delegated capture-phase `<audio>` playback mutex** (`attachAudioMutex`) so multiple lazy-loaded `preload="none"` audio previews never play over each other.
5. **Constraint-aware Secret Santa derangement solver & UTF-8 capability tokens** (`solveSecretSantaDraw`, `encodeCapabilityToken`, `decodeCapabilityToken`) for zero-database draw links sent over WhatsApp without collecting participant emails.
6. **Main-thread yielding helper** (`yieldToMain`) via `scheduler.yield()` + timeout fallback so Canvas PNG / QR sticker exports keep INP low.

## Used in Production

Extracted from the core browser utilities powering **[Calendrier Avent en Ligne](https://calendrieraventenligne.com/)** — a free, no-signup French online Advent calendar, Secret Santa, and musical holiday greeting studio.

Related pages & guides:
- [Tirage au sort Secret Santa en ligne sans e-mail](https://calendrieraventenligne.com/secret-santa)
- [Carte de Noël musicale personnalisée & étiquette QR à imprimer](https://calendrieraventenligne.com/carte-noel-musicale)
- [Idées de 24 cases pour un calendrier de l'Avent en ligne](https://calendrieraventenligne.com/idees-cases)
- [Calendrier de l'Avent collaboratif entre amis](https://calendrieraventenligne.com/entre-amis)
- [Comparatif des outils de calendrier de l'Avent en ligne (2026)](https://calendrieraventenligne.com/comparatif)
- [Calendrier de l'Avent digital entreprise & équipe](https://calendrieraventenligne.com/entreprise)
- [Guide de création sur mobile iPhone / Android et PC](https://calendrieraventenligne.com/comment-creer)

## Usage

```js
const {
  computeDoorUnlockState,
  buildDailyAdventIcs,
  canStartPaidAction,
  attachAudioMutex,
  solveSecretSantaDraw,
  encodeCapabilityToken,
  decodeCapabilityToken,
  yieldToMain,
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

// 3. Synchronously pre-check purchased credits before firing a paid AI request
const gate = canStartPaidAction({ meLoaded: true, paidCredits: 0, cost: 5 });
// -> { allowed: false, reason: 'not_enough_credits', missing: 5 }

// 4. Coordinate multiple lazy <audio preload="none"> previews inside a root node
// const detach = attachAudioMutex(document.querySelector('#studio-root'));

// 5. Run a Secret Santa draw with couple exclusions and build UTF-8 reveal links
const draw = solveSecretSantaDraw(
  ['Camille', 'Lucas', 'Sarah', 'Hugo', 'Léa', 'Théo'],
  [['Camille', 'Lucas'], ['Sarah', 'Hugo']],
);
const token = encodeCapabilityToken({ g: draw[0].giver, t: draw[0].receiver, org: 'Noël' });
const decoded = decodeCapabilityToken(token);

// 6. Yield to main thread before offscreen Canvas QR/PNG export
await yieldToMain();
```

## Interactive Playgrounds & Live Snippets

- **GitHub Pages Sandbox:** https://sunrain113.github.io/advent-ics-midnight-js/
- **GitHub Public Gist (Fisher-Yates + MRV Solver & UTF-8 `#r=` Token Codec):** https://gist.github.com/sunrain113/f3866c0081debefb2c83c3f68b36c9f5
- **CodePen Interactive Sandbox:** https://codepen.io/Jack-Song/pen/PwmvZpr
- **JSFiddle Interactive Sandbox:** https://jsfiddle.net/gLpkzn1h/

## Run Tests

```bash
node test.js
```

Verifies local-midnight boundary transitions (`23:59:59` vs `00:00:00`), mid-December catch-up unlocking, Dec-to-Jan year rollovers, custom `7`/`12`/`24`/`25` counts, RFC 5545 text escaping + UTF-8 octet folding + `CRLF` line endings, invalid date rejection, split credit pre-checks (`canStartPaidAction`), capture-phase `<audio>` playback mutual exclusion (`attachAudioMutex`), constraint-aware Secret Santa derangements (`solveSecretSantaDraw`), French UTF-8 capability tokens, and `yieldToMain()`.

<!-- TIER2_MIRRORS_START -->
## Documentation, Permanent DOI & Interactive Mirrors

- **Technical Documentation (Read the Docs):** [advent-ics-midnight-js.readthedocs.io/en/latest/](https://advent-ics-midnight-js.readthedocs.io/en/latest/)
- **Citable Software Archive (CERN Zenodo):** [Record `25320159` — DOI `10.5281/zenodo.25320159`](https://zenodo.org/records/25320159)
- **Internet Archive Release Snapshot (1.2.1):** [archive.org/details/advent-ics-midnight-js-v1.2.1](https://archive.org/details/advent-ics-midnight-js-v1.2.1)
- **Citable Code Archive (Figshare):** [Record `35489386` — DOI `10.6084/m9.figshare.35489386`](https://figshare.com/articles/code/advent-ics-midnight-js_v1_2_1_Zero-Dependency_Secret_Santa_MRV_Solver_Floating-Time_ICS_Library_MIT_/35489386)
- **JSR Registry (`@sunrain113/advent-ics-midnight-js`):** [jsr.io/@sunrain113/advent-ics-midnight-js](https://jsr.io/@sunrain113/advent-ics-midnight-js)
- **Hugging Face Static Space (Secret Santa MRV & ICS Sandbox):** [huggingface.co/spaces/jacksong113/secret-santa-ics-sandbox](https://huggingface.co/spaces/jacksong113/secret-santa-ics-sandbox) ([Direct Static App](https://jacksong113-secret-santa-ics-sandbox.static.hf.space/index.html))
- **GitHub Pages Secret Santa Derangement & `.ics` Playground:** [sunrain113.github.io/advent-ics-midnight-js/](https://sunrain113.github.io/advent-ics-midnight-js/)
- **Carte saisonnière :** [Carte de vœux 2027 gratuite, animée & musicale (PNG + QR)](https://calendrieraventenligne.com/carte-de-voeux-2027)
- **Git Mirrors & Codeberg Pages:** [Codeberg Repository](https://codeberg.org/jacksong/advent-ics-midnight-js) · [Codeberg Pages Static Sandbox](https://jacksong.codeberg.page/advent-ics-midnight-js/) · [GitLab Public Mirror](https://gitlab.com/szengning/advent-ics-midnight-js)
- **Engineering Write-Ups:** [DEV.to (Cutting Desktop INP by 58% & Local Canvas PNG Export)](https://dev.to/jack_song_638b02c614b3d97/cutting-desktop-inp-by-58-in-vanilla-js-greeting-apps-async-audiocontext-zero-has-grids-and-55c1) · [Hashnode](https://minigamedaily.hashnode.dev/cutting-desktop-inp-by-58-in-vanilla-js-greeting-apps-async-audiocontext-zero-has-grids-and-local-1-1-9-16-canvas-png-export)
- **Open-Source Index:** [SourceForge](https://sourceforge.net/projects/advent-ics-midnight-js/) · [Black Duck Open Hub](https://openhub.net/p/advent-ics-midnight-js)
- **Runnable Single-File Micro-Demos:** [GitHub Gist](https://gist.github.com/sunrain113/f3866c0081debefb2c83c3f68b36c9f5) · [CodePen](https://codepen.io/Jack-Song/pen/PwmvZpr) · [JSFiddle](https://jsfiddle.net/gLpkzn1h/)
- **Project Hubs:** [about.me](https://about.me/jacksong113) · [Carrd Portfolio](https://jacksong113.carrd.co/) · [Beacons Hub](https://beacons.ai/jacksong113)

### Citation (BibTeX)

``bibtex
@software{song_2026_advent_ics_midnight_js,
  author       = {Song, Jack},
  title        = {Advent Local-Midnight Unlock, Secret Santa Derangement & ICS Helpers (Vanilla JS)},
  year         = 2026,
  publisher    = {Zenodo},
  version      = {v1.2.1},
  doi          = {10.5281/zenodo.25320159},
  url          = {https://zenodo.org/records/25320159}
}
``
<!-- TIER2_MIRRORS_END -->

## License

MIT
