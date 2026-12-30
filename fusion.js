// Card fusion rules (the board is checked a moment after a player plays a card).
//
//   Finesse  : fuses with other Finesse: 2-3 join into "2×Finesse" / "3×Finesse".
//   Defense  : 2-3 Defense cards join the same way.
//   Precision: one Precision fuses ONCE with a complete 3×Finesse (priority) or, if there
//              is none, with a single Strike.
//   Strike   : only fuses with a Precision, once.
//   Base     : never fuses with Attack cards. As a REACTION it fuses with a Defense card (anyone's),
//              as many Base as you like; it can't be played in a reaction without a Defense on the board.
//
// Results are added together. Attack cards only fuse with cards played by the SAME player in the SAME turn.
// Every successful fusion also gives that player one random card (see main.js).
import { CARDS, MAX_STACK } from "./cards.js?v=39";

export const FUSION_WAIT_MS = 700;  // total wait (0.7 s) between playing a card and the fusion happening
export const FUSION_PULSE_MS = 250; // the last part of that wait, when the cards about to merge pulse

// Returns { removeIds, tile } for the next fusion that can happen, or null
export function planFusion(board, seq, playerId, handNo = 1) {
  const plan = planOne(board, seq, playerId, handNo);
  if (plan) plan.tile.fuserId = playerId; // the player who played the card that fused (draws the reward)
  return plan;
}

function planOne(board, seq, playerId, handNo) {
  const mine = board.filter((m) => m.card && m.seq === seq && m.playerId === playerId);  // both of the GM's hands fuse together
  const singles = (kind) => mine.filter((m) => m.kind === kind && !m.fusion);

  // 0) more Defense joining a Defense that already has a Base fused into it
  const defBase = mine.find((m) => m.fusion === "defense-base" && m.dcount < MAX_STACK);
  const newDef = singles("defense")[0];
  if (defBase && newDef) {
    const take = singles("defense").slice(0, MAX_STACK - defBase.dcount);
    const dcount = defBase.dcount + take.length;
    return build([defBase, ...take], { kind: "defense", fusion: "defense-base", dcount, bases: defBase.bases, count: dcount + defBase.bases, ...defenseLabels(dcount, defBase.bases), reaction: true });
  }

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
    if (trio) return build([precision, trio], { kind: "precision", fusion: "precision", count: 4, label: "Precision+3×Finesse", short: "P+3×F", reward: 2 });
    const strike = singles("strike")[0];
    if (strike) return build([precision, strike], { kind: "precision", fusion: "precision", count: 2, label: "Precision+Strike", short: "P+S" });
  }

  // 3) a Base played as a reaction joins a Defense card on the reaction stage (any player's)
  const base = singles("base").find((m) => m.reaction);
  if (base) {
    const defenses = board.filter((m) => m.card && m.seq === seq && m.reaction && m.kind === "defense" && m.id !== base.id && (!m.fusion || m.fusion === "stack-defense" || m.fusion === "defense-base"));
    const target = defenses.filter((m) => (m.bases || 0) < MAX_STACK).sort((a, b) => (a.playerId === playerId ? 0 : 1) - (b.playerId === playerId ? 0 : 1) || (a.bases || 0) - (b.bases || 0))[0]; // your own Defense first, then help someone else's
    if (target) {
      const dcount = target.fusion === "defense-base" ? target.dcount : target.count || 1;
      const bases = (target.bases || 0) + 1;
      return build([target, base], { kind: "defense", fusion: "defense-base", dcount, bases, count: dcount + bases, ...defenseLabels(dcount, bases), reaction: true });
    }
  }
  return null;
}

// Cards drawn for a finished fusion of this many cards: 2 cards -> 1, 3 or more -> 2.
// Cards that were already fused earlier have been paid for, so joining more never pays twice.
const rewardFor = (count) => (count >= 3 ? 2 : 1);

function defenseLabels(dcount, bases) {
  const lead = dcount > 1 ? `${dcount}×` : "";
  const tail = bases > 1 ? `${bases}×` : "";
  return { label: `${lead}Defense+${tail}Base`, short: `${lead}D+${tail}B` };
}

function build(members, extra) {
  const paid = members.reduce((sum, m) => sum + (m.rewarded || 0), 0);
  const rewarded = rewardFor(extra.count);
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
      reaction: !!members[0].reaction,
      handNo: members[0].handNo || 1, // a fused tile stays in the hand it came from (GM has two hands)
      counter: members.some((m) => m.counter), // a counter attack stays a counter attack when it fuses
      rewarded,
      reward: extra.reward !== undefined ? extra.reward : Math.max(0, rewarded - paid), // Precision joining a 3×Finesse always draws 2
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
