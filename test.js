'use strict';

const assert = require('node:assert/strict');
const {
  parseIsoDate,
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
} = require('./index.js');

// 1. Exact local-midnight unlock boundary (23:59:59 locked vs 00:00:00 unlocked)
{
  const beforeMidnight = new Date(2026, 11, 4, 23, 59, 59, 999);
  const atMidnight = new Date(2026, 11, 5, 0, 0, 0, 0);

  const sBefore = computeDoorUnlockState({ startDate: '2026-12-01', count: 24, now: beforeMidnight });
  assert.equal(sBefore[3].isUnlocked, true, 'Day 4 unlocked at Dec 4 23:59:59');
  assert.equal(sBefore[3].isToday, true);
  assert.equal(sBefore[4].isUnlocked, false, 'Day 5 locked before Dec 5 00:00:00');
  assert.equal(sBefore[4].isToday, false);

  const sAt = computeDoorUnlockState({ startDate: '2026-12-01', count: 24, now: atMidnight });
  assert.equal(sAt[4].isUnlocked, true, 'Day 5 unlocks right at local midnight');
  assert.equal(sAt[4].isToday, true);
  assert.equal(sAt[4].isPastCatchup, false);
  assert.equal(sAt[3].isPastCatchup, true, 'Day 4 becomes past catch-up on Dec 5');
}

// 2. Mid-December catch-up (start Dec 1, check Dec 10)
{
  const dec10 = new Date(2026, 11, 10, 14, 30, 0, 0);
  const doors = computeDoorUnlockState({ startDate: '2026-12-01', count: 24, now: dec10 });
  assert.equal(doors.filter((d) => d.isUnlocked).length, 10);
  assert.equal(doors[9].dayNumber, 10);
  assert.equal(doors[9].isToday, true);
  assert.equal(doors[10].isUnlocked, false);
}

// 3. Year rollover across Dec 20 + 24 doors into January 2027
{
  const jan5 = new Date(2027, 0, 5, 8, 0, 0, 0);
  const doors = computeDoorUnlockState({ startDate: '2026-12-20', count: 24, now: jan5 });
  assert.equal(doors[11].dateIso, '2026-12-31');
  assert.equal(doors[12].dateIso, '2027-01-01');
  assert.equal(doors[23].dateIso, '2027-01-12');
  assert.equal(doors[16].isToday, true);
  assert.equal(doors[17].isUnlocked, false);
}

// 4. Custom door counts (7, 12, 24, 25)
for (const count of [7, 12, 24, 25]) {
  const doors = computeDoorUnlockState({
    startDate: '2026-12-01',
    count,
    now: new Date(2026, 11, 1, 9, 0, 0, 0),
  });
  assert.equal(doors.length, count);
}

// 5. RFC 5545 .ics output, escaping, folding, and CRLF endings
{
  assert.equal(escapeIcsText('A, B; C\\D\nE'), 'A\\, B\\; C\\\\D\\nE');

  const longLine = 'DESCRIPTION:' + 'é'.repeat(60);
  const folded = foldIcsLine(longLine);
  assert.ok(folded.includes('\r\n '), 'Long lines fold with CRLF + space');
  for (const part of folded.split('\r\n')) {
    assert.ok(Buffer.byteLength(part, 'utf8') <= 75, 'Each folded line stays <= 75 UTF-8 octets');
  }

  const ics = buildDailyAdventIcs({
    title: 'Avent, Paris; 2026',
    url: 'https://calendrieraventenligne.com/',
    startDate: '2026-12-01',
    count: 7,
    alarmHour: 8,
  });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal((ics.match(/BEGIN:VEVENT\r\n/g) || []).length, 7);
  assert.equal((ics.match(/BEGIN:VALARM\r\n/g) || []).length, 7);
  assert.ok(ics.includes('SUMMARY:Avent\\, Paris\\; 2026'));
  assert.ok(ics.includes('TRIGGER;VALUE=DURATION:PT08H\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'Must use CRLF only (no bare LF)');
}

// 6. Invalid date & count rejection
{
  assert.throws(() => parseIsoDate('2026-02-30'), RangeError);
  assert.throws(() => parseIsoDate('12/01/2026'), RangeError);
  assert.throws(() => computeDoorUnlockState({ startDate: '2026-12-01', count: 0 }), RangeError);
}

// 7. Split credit wallet pre-check (canStartPaidAction)
{
  assert.deepEqual(
    canStartPaidAction({ meLoaded: false, paidCredits: 0, cost: 5 }),
    { allowed: true, reason: 'pending_hydration', missing: 0 },
  );
  assert.deepEqual(
    canStartPaidAction({ meLoaded: true, paidCredits: 2, cost: 5 }),
    { allowed: false, reason: 'not_enough_credits', missing: 3 },
  );
  assert.deepEqual(
    canStartPaidAction({ meLoaded: true, paidCredits: 5, cost: 5 }),
    { allowed: true, reason: 'ok', missing: 0 },
  );
  assert.deepEqual(
    canStartPaidAction({ meLoaded: true, paidCredits: 15, cost: 5 }),
    { allowed: true, reason: 'ok', missing: 0 },
  );
  assert.throws(() => canStartPaidAction({ meLoaded: true, paidCredits: 5, cost: -1 }), RangeError);
}

// 8. Capture-phase <audio> playback mutex (attachAudioMutex)
{
  let captured = false;
  let activeListener = null;
  let pausedIds = [];
  const makeAudio = (id) => ({
    id,
    tagName: 'AUDIO',
    pause() {
      pausedIds.push(id);
    },
  });
  const a1 = makeAudio('inline');
  const a2 = makeAudio('dialog');
  const a3 = makeAudio('spotlight');

  const fakeRoot = {
    addEventListener(type, fn, useCapture) {
      assert.equal(type, 'play');
      captured = Boolean(useCapture);
      activeListener = fn;
    },
    removeEventListener(type, fn, useCapture) {
      if (type === 'play' && fn === activeListener && Boolean(useCapture) === true) {
        activeListener = null;
      }
    },
    querySelectorAll(selector) {
      assert.equal(selector, 'audio');
      return [a1, a2, a3];
    },
  };

  const detach = attachAudioMutex(fakeRoot);
  assert.equal(captured, true, 'Must register listener in capture phase');

  // Playing a2 pauses a1 and a3, never a2 itself
  activeListener({ target: a2 });
  assert.deepEqual(pausedIds, ['inline', 'spotlight']);

  // Non-audio targets are ignored
  pausedIds = [];
  activeListener({ target: { tagName: 'VIDEO' } });
  assert.deepEqual(pausedIds, []);

  // Detach removes the capture listener
  detach();
  assert.equal(activeListener, null);
  assert.throws(() => attachAudioMutex(null), TypeError);
}

// 9. Constraint-aware Secret Santa derangement solver (solveSecretSantaDraw)
{
  const names = ['Camille', 'Lucas', 'Sarah', 'Hugo', 'Léa', 'Théo'];
  const exclusions = [
    ['Camille', 'Lucas'],
    ['Sarah', 'Hugo'],
  ];
  const pairs = solveSecretSantaDraw(names, exclusions);
  assert.equal(pairs.length, names.length);

  const givers = new Set(pairs.map((p) => p.giver));
  const receivers = new Set(pairs.map((p) => p.receiver));
  assert.equal(givers.size, names.length);
  assert.equal(receivers.size, names.length);

  for (const { giver, receiver } of pairs) {
    assert.notEqual(giver, receiver, 'No participant can draw themselves');
    assert.ok(
      !(
        (giver === 'Camille' && receiver === 'Lucas') ||
        (giver === 'Lucas' && receiver === 'Camille') ||
        (giver === 'Sarah' && receiver === 'Hugo') ||
        (giver === 'Hugo' && receiver === 'Sarah')
      ),
      `Exclusion violated: ${giver} -> ${receiver}`,
    );
  }

  // Tight impossible graph throws a clear Error
  assert.throws(
    () =>
      solveSecretSantaDraw(
        ['Alice', 'Bob', 'Claire'],
        [
          ['Alice', 'Bob'],
          ['Alice', 'Claire'],
        ],
      ),
    /Unsatisfiable Secret Santa constraints/,
  );
  assert.throws(() => solveSecretSantaDraw(['Alice', 'alice']), RangeError);
}

// 10. UTF-8 URL-safe capability token round-trip (French accents) + yieldToMain
(async () => {
  const payload = { g: 'Chloé', t: 'Noël & Cœur ❤️', org: 'Équipe Café', b: '10 €' };
  const token = encodeCapabilityToken(payload);
  assert.ok(/^[A-Za-z0-9_-]+$/.test(token), 'Capability token must be URL-safe without padding');
  assert.deepEqual(decodeCapabilityToken(token), payload);
  assert.throws(() => decodeCapabilityToken(''), TypeError);

  await yieldToMain();
  console.log('All 10 advent-ics-midnight-js test groups passed.');
})();
