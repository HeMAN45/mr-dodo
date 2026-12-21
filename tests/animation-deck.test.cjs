const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createShuffleDeck,
  SUMMON_PATTERNS,
  REACTION_PATTERNS,
  REMINDER_ENTRANCES,
} = require("../desktop/animation-deck.cjs");

test("each summon uses a different animation until its shuffle is exhausted", () => {
  const deck = createShuffleDeck(SUMMON_PATTERNS, () => 0.42);
  const first = Array.from({ length: SUMMON_PATTERNS.length }, () =>
    deck.next(),
  );
  const second = Array.from({ length: SUMMON_PATTERNS.length }, () =>
    deck.next(),
  );
  assert.equal(new Set(first).size, SUMMON_PATTERNS.length);
  assert.equal(new Set(second).size, SUMMON_PATTERNS.length);
  assert.notEqual(first.at(-1), second[0]);
});

test("all summon and pet reactions correspond to actual library animations", async () => {
  const { ANIMATIONS } = await import("../src/mascot/catalog.js");
  const library = new Set(ANIMATIONS.map(({ id }) => id));
  for (const id of [
    ...SUMMON_PATTERNS,
    ...REACTION_PATTERNS,
    ...Object.keys(REMINDER_ENTRANCES),
  ]) {
    assert.ok(library.has(id), `Missing animation: ${id}`);
  }
  assert.ok(SUMMON_PATTERNS.length >= 40);
  assert.equal(ANIMATIONS.length, 70);
});

test("reminder entrances rotate without repeating and reveal promptly", () => {
  const ids = Object.keys(REMINDER_ENTRANCES);
  const deck = createShuffleDeck(ids, () => 0.3);
  const ordered = Array.from({ length: ids.length }, () => deck.next());
  assert.equal(new Set(ordered).size, ids.length);
  assert.ok(ids.length >= 24);
  assert.ok(
    Object.values(REMINDER_ENTRANCES).every(
      (duration) => duration >= 1000 && duration <= 4000,
    ),
  );
  assert.notEqual(deck.next(), ordered.at(-1));
});
