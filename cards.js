// The card types. Change names, dice and rules here.
//
//  group:        "light" (Finesse) / "medium" (Precision) / "heavy" (Strike) are Attack cards, "aux" are Auxiliary cards
//  sides:        the die the card rolls (1D3, 1D5, 1D10)
//  explodes:     a roll of 10 rolls again and adds to the result (flashes silver)
//  reactionOnly: can only be played when it is NOT your turn
//  defendsCounter: besides reactions, the player whose turn it is may play it (unfused with Base) when an opponent has a Counter Attack on the board; it takes damage off the counter attack
//  breaksBoardLimit: can be played even when the stage already has 5 cards
//  counter:      can ALSO be played in a reaction as the one Counter Attack (it can fuse with your own Finesse / Precision)
//  counterJoin:  in a reaction it can only join your own full 3×Finesse counter attack
//  turnOnly:     can only be played on your own turn (never as a reaction)
//  explodeSides: when "explodes" triggers (a roll of 10) the extra roll uses this die (1D5)
//  reactionNeedsDefense: as a reaction it can only be played when a Defense card is on the board; it then fuses into that Defense
//  abbr:         the letter shown on cards (F, P, S, D, A)
//  inDeck:       false = the card exists but is never drawn
//  attack:       its result counts as damage on the board counter
//  defends:      its result is taken OFF the damage counter
//  perfectOn:    rolling this number is a perfect defense: ALL damage is negated
//  bonusPerBasePlay: every time a Base is played, each Base on the stage (itself included) gains this much
//  bonusWhenFull: + this much when the card fills the last (5th) spot of its stage
//  bonusPerAux:  adds +1 for every Auxiliary card on the board (counting itself)
export const CARDS = {
  finesse: {
    abbr: "F", name: "Finesse", sides: 3, group: "light", attack: true, counter: true,
    info: "Attack. 1D3. Fuses with other Finesse cards (up to 3). In a reaction it is a Counter Attack (only one on the board; only your own Finesse and Precision can fuse with it).",
  },
  precision: {
    abbr: "P", name: "Precision", sides: 5, group: "medium", attack: true, counterJoin: true,
    info: "Attack. 1D5. Fuses once with Finesse or Strike cards (a full 3 Finesse first, otherwise a Strike). Not playable in a reaction, except to join your own 3×Finesse counter attack.",
  },
  strike: {
    abbr: "S", name: "Strike", sides: 10, group: "heavy", attack: true, explodes: true, explodeSides: 5, turnOnly: true,
    info: "Attack. 1D10. Rolls another D5 on a 10. Cannot be played when it is not your turn.",
  },
  defense: {
    abbr: "D", name: "Defense", sides: 10, group: "aux", defends: true, perfectOn: 10, reactionOnly: true, breaksBoardLimit: true, defendsCounter: true,
    info: "Auxiliary. 1D10. Reaction only. Its result is taken off the damage. Fuses with other Defense (up to 3). Rolling a 10 is a perfect defense: ALL damage is negated.",
  },
  base: {
    abbr: "B", name: "Base", sides: 5, group: "base", attack: true, bonusWhenFull: 1, bonusPerBasePlay: 1, reactionNeedsDefense: true,
    info: "Attack. 1D5. Fuses with no Attack card, +1 when the board is full. As a reaction it fuses with a Defense card, and can only be played when a Defense card is on the board.",
  },
  auxiliary: {
    abbr: "A", name: "Auxiliary", sides: 10, group: "aux", bonusPerAux: true,
    info: "Auxiliary. 1D10, +1 for each Auxiliary card on the board. Action or reaction.",
    inDeck: false, // exists, but can't be drawn yet (it needs conditions that will be added later)
  },
};

export const CARD_KEYS = Object.keys(CARDS);
export const MAX_STACK = 3; // most Finesse (or Defense) cards that can fuse together
const DECK = CARD_KEYS.filter((k) => CARDS[k].inDeck !== false); // what can be drawn
// Draw a random card. Kinds listed in `prefer` are PREFER_WEIGHT times as likely (used by the refill priority button).
const PREFER_WEIGHT = 3;
export function randomCardKind(prefer = []) {
  const weights = DECK.map((k) => (prefer.includes(k) ? PREFER_WEIGHT : 1));
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < DECK.length; i++) {
    roll -= weights[i];
    if (roll < 0) return DECK[i];
  }
  return DECK[DECK.length - 1];
}
export const inDeck = (kind) => DECK.includes(kind);
