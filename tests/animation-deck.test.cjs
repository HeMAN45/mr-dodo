const test = require("node:test");
const assert = require("node:assert/strict");
const { DodoStore } = require("../desktop/store.cjs");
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

test("every pixel character has a selectable smooth counterpart with its own color preference", async () => {
  const { CHARACTERS } = await import("../src/mascot/catalog.js");
  const pixel = Object.entries(CHARACTERS).filter(
    ([, item]) => item.style === "pixel",
  );
  const smooth = Object.entries(CHARACTERS).filter(
    ([, item]) => item.style === "smooth",
  );
  assert.equal(pixel.length, 6);
  assert.equal(smooth.length, 7);
  assert.equal(CHARACTERS.ripple.style, "smooth");
  const store = new DodoStore(":memory:");
  try {
    for (const [key, item] of pixel) {
      const counterparts = smooth.filter(
        ([, candidate]) => candidate.type === item.type,
      );
      assert.equal(counterparts.length, 1);
      const [smoothKey, variant] = counterparts[0];
      assert.equal(variant.color, item.color);
      const saved = store.saveSettings({
        character: smoothKey,
        colors: { [key]: "#123456", [smoothKey]: "#abcdef" },
      });
      assert.equal(saved.character, smoothKey);
      assert.equal(saved.colors[smoothKey], "#abcdef");
      assert.equal(saved.colors[key], "#123456");
      assert.equal(store.saveSettings({ character: key }).character, key);
    }
    assert.equal(
      store.saveSettings({ character: "ripple" }).character,
      "ripple",
    );
  } finally {
    store.close();
  }
});
