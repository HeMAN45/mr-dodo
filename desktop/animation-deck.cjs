// Summons combine unusual entrances with playful, self-contained performances.
// Each shuffle is exhausted before any of its animations can repeat.
const SUMMON_PATTERNS = [
  "drop",
  "swing",
  "climb",
  "left",
  "right",
  "wall",
  "ceiling",
  "ghost",
  "walk",
  "follow",
  "hide",
  "roll",
  "fall",
  "nap",
  "welcome",
  "rise",
  "comet",
  "parachute",
  "portal",
  "pinball",
  "zip",
  "toppeek",
  "orbit",
  "teleport",
  "bubble",
  "peekaboo",
  "haunt",
  "boom",
  "herodrop",
  "crawl",
  "wave",
  "dance",
  "laugh",
  "hug",
  "kiss",
  "clap",
  "stretch",
  "headphones",
  "wizard",
  "spark",
  "happy",
  "excited",
  "celebrate",
  "surprise",
  "confused",
  "thinking",
  "shy",
  "snack",
];

// Reminder entrances are deliberately shorter than the full summon performances.
// The reveal occurs while the character is visible, before a looping clip exits.
const REMINDER_ENTRANCES = Object.freeze({
  left: 1650,
  right: 1650,
  drop: 1800,
  swing: 2200,
  wall: 2250,
  ceiling: 2350,
  hide: 1150,
  fall: 2100,
  rise: 1700,
  comet: 2600,
  parachute: 3300,
  portal: 1900,
  pinball: 3250,
  zip: 1700,
  toppeek: 3400,
  orbit: 2600,
  teleport: 3400,
  bubble: 3700,
  ghost: 2100,
  walk: 2100,
  roll: 2000,
  peekaboo: 2550,
  haunt: 2400,
  boom: 1500,
  herodrop: 2250,
  crawl: 2900,
});

const REACTION_PATTERNS = [
  "pet",
  "happy",
  "wave",
  "laugh",
  "dance",
  "hug",
  "kiss",
  "clap",
  "stretch",
  "headphones",
  "wizard",
  "spark",
  "excited",
  "celebrate",
  "surprise",
  "confused",
  "thinking",
  "shy",
  "pout",
  "hideface",
  "snack",
];

function createShuffleDeck(patterns, random = Math.random) {
  const unique = [...new Set(patterns)];
  if (unique.length === 0)
    throw new Error("An animation deck cannot be empty.");
  let remaining = [],
    last;

  function refill() {
    remaining = [...unique];
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }
    // Avoid the same animation at the boundary between two complete shuffles.
    if (remaining.length > 1 && remaining[remaining.length - 1] === last) {
      [remaining[0], remaining[remaining.length - 1]] = [
        remaining[remaining.length - 1],
        remaining[0],
      ];
    }
  }

  return {
    next() {
      if (remaining.length === 0) refill();
      last = remaining.pop();
      return last;
    },
  };
}

module.exports = {
  SUMMON_PATTERNS,
  REACTION_PATTERNS,
  REMINDER_ENTRANCES,
  createShuffleDeck,
};
