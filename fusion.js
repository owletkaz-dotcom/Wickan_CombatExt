// Card fusion rules (the board is checked a moment after a player plays a card).
//
//   D3  : two or three D3s on the board join into one "2D3" / "3D3" card (max 3).
//         A "2D3" can take one more D3 to become "3D3".
//   D6  : one D6 fuses ONCE with a complete 3D3, or - if there is no 3D3 - with a single D10.
//         (the 3D3 has priority)
//   D10 : fuses only with a D6, once. (Also: a D10 that rolls 10 rolls again - see rollD10.)
//
// Results are added together. Only cards played by the SAME player in the SAME turn fuse.
// Every successful fusion also gives that player one random card (see main.js).
export const FUSION_WAIT_MS = 700;  // total wait (0.7 s) between playing a card and the fusion happening
export const FUSION_PULSE_MS = 250; // the last part of that wait, when the cards about to merge pulse

// Returns { removeIds, tile } for the next fusion that can happen, or null
export function planFusion(board, seq, playerId) {
  const mine = board.filter((m) => m.card && m.seq === seq && m.playerId === playerId);
  const singles = (sides) => mine.filter((m) => m.sides === sides && !m.fusion);

  // 1) D3s
  const group = mine.find((m) => m.fusion === "d3" && m.d3count < 3);
  const have = group ? group.d3count : 0;
  const take = singles(3).slice(0, 3 - have);
  if (take.length >= 1 && have + take.length >= 2) {
    const members = group ? [group, ...take] : take;
    const count = have + take.length;
    return build(members, { sides: 3, label: `${count}D3`, fusion: "d3", d3count: count });
  }

  // 2) a D6 with a complete 3D3 (priority) or a D10
  const d6 = singles(6)[0];
  if (d6) {
    const trio = mine.find((m) => m.fusion === "d3" && m.d3count === 3);
    if (trio) return build([d6, trio], { sides: 6, label: "D6+3D3", fusion: "d6" });
    const d10 = singles(10)[0];
    if (d10) return build([d6, d10], { sides: 6, label: "D6+D10", fusion: "d6" });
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
      statLabel: "",
      statBonus: 0,
      total,
      ...extra,
    },
  };
}

// A D10 that rolls the maximum (10) rolls again and adds to its result. Returns the list of rolls.
export function rollD10(random = Math.random, maxRolls = 6) {
  const rolls = [];
  do {
    rolls.push(1 + Math.floor(random() * 10));
  } while (rolls[rolls.length - 1] === 10 && rolls.length < maxRolls);
  return rolls;
}
