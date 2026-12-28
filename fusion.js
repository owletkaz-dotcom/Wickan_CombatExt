// Card fusion rules (the board is checked a moment after a player plays a card).
//
//   Finesse  : fuses with other Finesse: 2-3 join into "2×Finesse" / "3×Finesse".
//   Defense  : 2-3 Defense cards join the same way.
//   Precision: one Precision fuses ONCE with a complete 3×Finesse (priority) or, if there
//              is none, with a single Strike.
//   Strike   : only fuses with a Precision, once.
//   Base     : never fuses.
//
// Results are added together. Only cards played by the SAME player in the SAME turn fuse.
// Every successful fusion also gives that player one random card (see main.js).
import { CARDS, MAX_STACK } from "./cards.js?v=23";

export const FUSION_WAIT_MS = 700;  // total wait (0.7 s) between playing a card and the fusion happening
export const FUSION_PULSE_MS = 250; // the last part of that wait, when the cards about to merge pulse

// Returns { removeIds, tile } for the next fusion that can happen, or null
export function planFusion(board, seq, playerId) {
  const mine = board.filter((m) => m.card && m.seq === seq && m.playerId === playerId);
  const singles = (kind) => mine.filter((m) => m.kind === kind && !m.fusion);

  // 1) stacks of the same card: Finesse and Defense
  for (const [kind, fusion] of [["finesse", "stack-finesse"], ["defense", "stack-defense"]]) {
    const group = mine.find((m) => m.fusion === fusion && m.count < MAX_STACK);
    const have = group ? group.count : 0;
    const take = singles(kind).slice(0, MAX_STACK - have);
    if (take.length >= 1 && have + take.length >= 2) {
      const count = have + take.length;
      return build(group ? [group, ...take] : take, { kind, fusion, count, label: `${count}×${CARDS[kind].name}`, short: `${count}×${CARDS[kind].abbr}` });
    }
  }

  // 2) a Precision with a complete 3xFinesse (priority) or a Strike
  const precision = singles("precision")[0];
  if (precision) {
    const trio = mine.find((m) => m.fusion === "stack-finesse" && m.count === MAX_STACK);
    if (trio) return build([precision, trio], { kind: "precision", fusion: "precision", count: 4, label: "Precision+3×Finesse", short: "P+3×F" });
    const strike = singles("strike")[0];
    if (strike) return build([precision, strike], { kind: "precision", fusion: "precision", count: 2, label: "Precision+Strike", short: "P+S" });
  }
  return null;
}

function build(members, extra) {
  const total = members.reduce((sum, m) => sum + m.total, 0);
  return {
    removeIds: members.map((m) => m.id),
    tile: {
      id: crypto.randomUUID(),
      who: members[0].who,
      playerId: members[0].playerId,
      seq: members[0].seq,
      card: true,
      icon: "🎲",
      formula: extra.label,
      rolls: [total],
      mod: 0,
      bonus: 0,
      perfect: members.some((m) => m.perfect), // a fused Defense keeps its perfect defense
      statLabel: "",
      statBonus: 0,
      total,
      ...extra,
    },
  };
}

// A d10 that rolls the maximum (10) rolls again and adds to its result. Returns the list of rolls.
export function rollD10(random = Math.random, maxRolls = 6) {
  const rolls = [];
  do {
    rolls.push(1 + Math.floor(random() * 10));
  } while (rolls[rolls.length - 1] === 10 && rolls.length < maxRolls);
  return rolls;
}
