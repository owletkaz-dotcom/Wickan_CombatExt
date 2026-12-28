// Turn rules for the initiative tracker (shared by the bar and the strip).
//
//  - Nobody's turn is fixed. When a turn ends, one of the tokens that have NOT
//    played yet this round is picked at random.
//  - The token with the highest initiative number has a 70% chance to be picked.
//    The other 30% is shared between the remaining tokens (a higher number gets a
//    bigger slice of it). If several tokens tie for highest, they share the 70%.
//  - A token whose turn has ended is greyed out ("done") and can't be picked again
//    until the round is over. When everyone has played, the next round starts and
//    all tokens are un-greyed.
//
// Change the number below to change the chance for the highest token.
export const TOP_CHANCE = 0.7;

// Fills in anything missing (also upgrades data saved by older versions)
export function normalize(data) {
  const d = data || {};
  const list = Array.isArray(d.list) ? d.list.map((e) => ({ ...e, done: !!e.done })) : [];
  const activeId = list.some((e) => e.id === d.activeId) ? d.activeId : null;
  // seq counts every turn change; history lists the turns already finished this round
  const history = Array.isArray(d.history) ? d.history.filter((h) => h && Number.isFinite(h.seq)) : [];
  // endRequested: the player whose turn it is pressed "Next turn" to tell the GM they are done
  return { round: d.round || 1, activeId, seq: Number.isFinite(d.seq) ? d.seq : 0, history, list, endRequested: !!d.endRequested && !!activeId };
}

// How likely each remaining token is to be picked: [{ entry, chance }] (chances add up to 1)
export function chances(remaining) {
  if (remaining.length === 0) return [];
  if (remaining.length === 1) return [{ entry: remaining[0], chance: 1 }];
  const top = Math.max(...remaining.map((e) => e.value));
  const tops = remaining.filter((e) => e.value === top);
  const rest = remaining.filter((e) => e.value !== top);
  if (rest.length === 0) return tops.map((entry) => ({ entry, chance: 1 / tops.length }));
  const weight = (e) => Math.max(e.value, 1);
  const restTotal = rest.reduce((sum, e) => sum + weight(e), 0);
  return [
    ...tops.map((entry) => ({ entry, chance: TOP_CHANCE / tops.length })),
    ...rest.map((entry) => ({ entry, chance: ((1 - TOP_CHANCE) * weight(entry)) / restTotal })),
  ];
}

export function pickNext(remaining, random = Math.random) {
  const table = chances(remaining);
  let roll = random();
  for (const { entry, chance } of table) {
    if (roll < chance) return entry;
    roll -= chance;
  }
  return table.length ? table[table.length - 1].entry : null;
}

// "Start round" / "End turn": ends the current turn (if any) and picks who goes next.
// Returns a new initiative object.
export function endTurn(initiative, random = Math.random) {
  const next = normalize(initiative);
  const active = next.list.find((e) => e.id === next.activeId);
  if (active) {
    active.done = true;
    next.history.push({ seq: next.seq, name: active.name, value: active.value, ownerId: active.ownerId || "", ownerName: active.ownerName || "" });
  }
  next.endRequested = false;
  next.seq += 1; // a new turn starts: the board is fresh

  let remaining = next.list.filter((e) => !e.done);
  if (remaining.length === 0 && next.list.length > 0) {
    next.round += 1; // everyone has played: new round, un-grey everyone
    next.history = []; // ...and the turn history of the finished round is deleted
    next.list.forEach((e) => (e.done = false));
    remaining = next.list;
  }
  const chosen = pickNext(remaining, random);
  next.activeId = chosen ? chosen.id : null;
  return next;
}
