// Marks & Cards - extension for Owlbear Rodeo
// Loads the official Owlbear SDK straight from the web (no install needed).
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { rollDice } from "./actions.js?v=42";
import { normalize, endTurn, chances } from "./turns.js?v=42";
import { planFusion, rollD10, FUSION_WAIT_MS, FUSION_PULSE_MS } from "./fusion.js?v=42";
import { CARDS, MAX_STACK, randomCardKind, inDeck } from "./cards.js?v=42";
import { isStripWanted, setStripWanted, hideAll, listenForToggle, announce, showToast } from "./bar.js?v=42";

// ---------- Initiative sidebar button ----------
// Set up first and on its own, so nothing else in this file can stop it working.
OBR.onReady(() => {
  const button = document.getElementById("toggle-strip");
  const showState = () => {
    const on = isStripWanted();
    const section = document.getElementById("initiative");
    if (section) section.hidden = !on; // hides the turn line, Add/Clear buttons and number box too
    button.textContent = on ? "◀ Initiative" : "▶ Initiative";
    button.classList.toggle("on", on);
  };
  button.onclick = async () => {
    await setStripWanted(!isStripWanted());
    showState();
  };
  showState();
  // Minimize / restore (same button; the minimized bar is a small separate page)
  const mini = document.body.classList.contains("mini");
  const min = document.getElementById("minimize");
  if (mini) { min.innerHTML = "&#9633;"; min.title = "Restore the bar"; }
  // The bar can't close and reopen itself (it would shut its own page), so the
  // always-running background page does the work when we ask it.
  min.onclick = () => announce(mini ? "restore" : "minimize");
  // Backup for the sword icon: the bar can close itself (and the strip) too
  listenForToggle((cmd) => { if (cmd === "hide") hideAll().catch(() => {}); });
});

// Names used to store/share data. Change "com.example" to something unique to you.
const NS = "com.example.combat";
const INIT_KEY = `${NS}/initiative`;     // shared with everyone in the room
const CHAT_CHANNEL = `${NS}/chat`;       // live messages between players
const HAND_KEY = `${NS}/my-hand`;        // your cards, saved on YOUR browser only (one hand per player)
const LIMIT_KEY0 = `${NS}/my-turn-limits`;  // how many discards/refills you used this turn
const TALLY_KEY = `${NS}/my-action-count`; // GM only: actions this turn
const NOTICE_CHANNEL = `${NS}/notice`;   // "Mira discarded a card" announcements for everyone
let handKey = HAND_KEY;
let handBase = HAND_KEY;
const STATS_KEY = `${NS}/my-stats`;      // saved on YOUR browser only
const BOARD_KEY = `${NS}/my-board`;      // what happened this round, so hiding the bar doesn't wipe it
const BOARD_LIMIT = 300;

// ----- Rules per turn -----
const DISCARDS_PER_TURN = 2;
const REFILLS_PER_TURN = 1;
const DEAL_STAGGER_MS = 70; // gap between cards appearing when you refill your hand
const BOARD_CARD_LIMIT = 5;
const REACTION_CARDS_PER_PLAYER = 1; // non-GM players: cards they may drop on the reaction board per turn // cards allowed on one stage of the board

// ----- The cards (see cards.js) -----
const HAND_SIZE = 5;

const STAT_NAMES = ["STR", "AGI", "GRD", "VIS", "COG", "SKI"];

// ---------- Saving / loading (this browser only) ----------
function load(key, fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved !== null && saved !== undefined) return saved;
  } catch {}
  return fallback;
}

function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

// ---------- State ----------
let initiative = normalize(null); // { round, activeId, list: [{ id, name, value, tokenId?, done }] }
// (actions that came from the old World Formula library are dropped)
let hand = loadHand();
let board = loadList(BOARD_KEY, []).filter((m) => Number.isFinite(m.seq)); // every roll, stamped with its turn
let tally = load(TALLY_KEY, { seq: -1, n: 0 }); // GM only: { seq: which turn, n: actions so far }
let handNo = 1; // the GM has two hands (1 and 2); everyone else only has hand 1
const limitKey = () => (handNo === 1 ? LIMIT_KEY0 : `${LIMIT_KEY0}/2`);
let used = load(limitKey(), { seq: -1, discard: 0, refill: 0 }); // limits used this turn
let viewBack = 0; // 0 = the live board, 1 = the previous turn, 2 = the one before...
let stats = loadStats();
let playerName = "Player";
let isGM = false;
let myId = ""; // my Owlbear player id (used to tell whose token / whose card it is)

// GM only: swap between hand 1 and hand 2 (each keeps its own cards and its own discard/refill limits)
function switchHand() {
  if (!isGM) return;
  save(handKey, hand);
  save(limitKey(), used);
  handNo = handNo === 1 ? 2 : 1;
  handKey = handNo === 1 ? handBase : `${handBase}/2`;
  hand = loadHand();
  used = load(limitKey(), { seq: -1, discard: 0, refill: 0 });
  renderHand();
  renderHandTag();
  showToast(`Hand ${handNo}`, 1200);
}
function renderHandTag() {
  const tag = $("hand-tag");
  tag.hidden = !isGM;
  tag.textContent = `Hand ${handNo}`;
  tag.classList.toggle("two", handNo === 2);
}

function loadHand() {
  const saved = load(handKey, null);
  const hand = Array.isArray(saved) ? saved.slice(0, HAND_SIZE) : [];
  while (hand.length < HAND_SIZE) hand.push(null);
  return hand.map((c) => (c && CARDS[c.kind] && inDeck(c.kind) ? c : null)); // cards that are gone (or not in the deck) are dropped
}

function loadList(key, fallback) {
  const saved = load(key, fallback);
  return Array.isArray(saved) ? saved : fallback;
}

function loadStats() {
  const result = {};
  STAT_NAMES.forEach((s) => (result[s] = 3)); // everyone starts at 3
  const saved = load(STATS_KEY, null);
  if (saved && typeof saved === "object") {
    STAT_NAMES.forEach((s) => {
      if (Number.isFinite(saved[s])) result[s] = saved[s];
    });
  }
  return result;
}

// ---------- Helpers ----------
const $ = (id) => document.getElementById(id);

// Warnings pop up in the bottom-right corner of the Owlbear screen for one second
// (so they never squeeze the board). Empty text = nothing to show.
function showError(id, text) {
  if (text) showToast(text, 1000);
}

// ---------- Page tabs ----------
function setupTabs() {
  // Only the three page tabs (they have data-tab). The Hide button must be left alone.
  const buttons = document.querySelectorAll("#tabs button[data-tab]");
  buttons.forEach((btn) => {
    btn.onclick = () => {
      buttons.forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".tab").forEach((t) => {
        t.classList.toggle("active", t.id === `tab-${btn.dataset.tab}`);
      });
    };
  });
}

// ---------- Initiative tracker ----------
async function saveInitiative() {
  pruneBoard();
  await OBR.room.setMetadata({ [INIT_KEY]: initiative });
}

// The list of portraits itself lives in the narrow strip (initiative.js).
// Here we only show the round and whose turn it is.
function renderInitiative() {
  $("round").textContent = `Round ${initiative.round}`;
  const active = initiative.list.find((e) => e.id === initiative.activeId);
  const mine = !!(active && active.ownerId === myId);
  $("next-turn").textContent = initiative.activeId ? "Next turn" : "Start round";
  // Only the GM moves the turn on. The player whose turn it is can press it to tell the GM they are done.
  $("next-turn").disabled = !isGM && !mine;
  $("next-turn").title = isGM ? "" : mine ? "Tell the GM your turn is over" : "Only the GM moves to the next turn";
  $("next-turn").classList.toggle("alert", isGM && initiative.endRequested); // black = a player is done
  $("init-clear").hidden = !isGM; // Clear is for the GM only
  $("init-clear").style.display = isGM ? "" : "none";
  $("prev-turn").disabled = !isGM && initiative.history.length === 0; // the GM keeps it enabled (right-click swaps hands)
  if (viewBack > initiative.history.length) viewBack = 0;
  renderBoard();
  renderTracker();
  refreshHandLock();
}

// Add people and keep the list sorted (highest first). Whose turn it is doesn't change.
function addEntries(entries) {
  initiative.list.push(...entries.map((e) => ({ ...e, done: false })));
  initiative.list.sort((a, b) => b.value - a.value);
  return saveInitiative();
}

// Adds whatever tokens you have selected on the map.
// Each token rolls 1d20 for its initiative (change "1d20" below for another rule).
async function addSelectedTokens() {
  showError("init-error", "");
  try {
    const selection = await OBR.player.getSelection();
    if (!selection || selection.length === 0) {
      showError("init-error", "Select one or more tokens on the map first.");
      return;
    }
    const found = await OBR.scene.items.getItems(selection);
    const tokens = found.filter((i) => i.type === "IMAGE");
    if (tokens.length === 0) {
      showError("init-error", "That selection has no tokens (pictures) in it.");
      return;
    }
    // Optional: a number typed in the small box is used instead of rolling 1d20
    const box = $("init-number");
    const typed = box.value.trim();
    const manual = typed === "" ? null : Number(typed);
    if (manual !== null && !Number.isFinite(manual)) {
      showError("init-error", "Type a number in the small box (or leave it empty to roll 1d20).");
      return;
    }
    const byToken = new Map(initiative.list.filter((e) => e.tokenId).map((e) => [e.tokenId, e]));
    const fresh = tokens.filter((t) => !byToken.has(t.id));
    const existing = tokens.filter((t) => byToken.has(t.id));
    // Pressing Add on tokens that are already listed makes them YOURS (handy when the GM added them)
    const claimed = existing.filter((t) => byToken.get(t.id).ownerId !== myId);
    claimed.forEach((t) => { const e = byToken.get(t.id); e.ownerId = myId; e.ownerName = playerName; });
    if (claimed.length > 0) showToast(`You now own ${claimed.length} token${claimed.length > 1 ? "s" : ""} in the initiative.`, 2000);
    if (fresh.length === 0 && claimed.length === 0 && (manual === null || existing.length === 0)) {
      showError("init-error", "Those tokens are already in the initiative. Type a number in the small box to change their value.");
      return;
    }
    // A typed number also updates tokens that are already in the list
    if (manual !== null) existing.forEach((t) => { byToken.get(t.id).value = manual; });
    await addEntries(
      fresh.map((t) => ({
        id: crypto.randomUUID(),
        tokenId: t.id,
        name: (t.text && t.text.plainText && t.text.plainText.trim()) || t.name || "Token",
        value: manual !== null ? manual : rollDice("1d20").total,
        ownerId: myId,       // whoever pressed "Add selected tokens" owns the token
        ownerName: playerName,
      }))
    );
    box.value = "";
  } catch (e) {
    showError("init-error", "Couldn't read the map: " + (e && e.message ? e.message : e));
  }
}

function setupInitiativeControls() {
  $("init-tokens").onclick = addSelectedTokens;

  const nextTurn = () => {
    if (initiative.list.length === 0) return;
    if (!isGM) { // a player: just tell the GM
      const me = initiative.list.find((e) => e.id === initiative.activeId);
      if (!me || me.ownerId !== myId || initiative.endRequested) return;
      initiative = { ...initiative, endRequested: true };
      saveInitiative();
      showToast("The GM has been told your turn is over.", 2000);
      return;
    }
    viewBack = 0;
    initiative = endTurn(initiative); // greys out the finished token, randomly picks the next
    saveInitiative();
  };

  // Left-click = Next turn (everyone). GM only: right-click swaps between the two hands.
  $("next-turn").onclick = nextTurn;
  $("next-turn").oncontextmenu = (e) => { if (!isGM) return; e.preventDefault(); switchHand(); };

  // Clear button (GM):  left-click = clear the board,  middle-click = clear the initiative AND the board,  right-click = discard everyone's hands
  const clearBtn = $("init-clear");
  const tell = (kind) => OBR.broadcast.sendMessage(NOTICE_CHANNEL, { kind, who: playerName, seq: initiative.seq, playerId: myId }, { destination: "ALL" }).catch(() => {});
  clearBtn.onclick = () => {
    if (!isGM) return;
    flashClear();
    tell("clearboard"); // the initiative and round are left alone
  };
  clearBtn.onmousedown = (e) => { if (e.button === 1) e.preventDefault(); }; // no auto-scroll circle
  clearBtn.onauxclick = (e) => {
    if (e.button !== 1 || !isGM) return;
    e.preventDefault();
    flashClear();
    tell("clearboard");
    initiative = { ...normalize(null), seq: initiative.seq + 1 }; // a fresh turn number also empties the board
    viewBack = 0;
    saveInitiative();
  };
  clearBtn.oncontextmenu = (e) => {
    e.preventDefault();
    if (!isGM) return;
    flashClear();
    tell("wipe");
  };
  function flashClear() {
    clearBtn.classList.remove("flash-black"); void clearBtn.offsetWidth; clearBtn.classList.add("flash-black");
    setTimeout(() => clearBtn.classList.remove("flash-black"), 700);
  }

  const prevTurn = () => {
    if (viewBack < initiative.history.length) viewBack += 1;
    renderBoard();
  };
  $("prev-turn").onclick = prevTurn;
  $("prev-turn").oncontextmenu = (e) => { if (!isGM) return; e.preventDefault(); switchHand(); };
  $("board-live").onclick = () => {
    viewBack = 0;
    renderBoard();
  };
}

// ---------- Limits per turn ----------
// Returns true (and counts it) if you may still do this action this turn.
function useLimit(kind) {
  if (used.seq !== initiative.seq) used = { seq: initiative.seq, discard: 0, refill: 0 };
  const max = kind === "discard" ? DISCARDS_PER_TURN : REFILLS_PER_TURN;
  if (used[kind] >= max) {
    showToast(
      kind === "discard"
        ? `No more discards this turn (limit ${DISCARDS_PER_TURN}).`
        : `You can't refill your hand again this turn (limit ${REFILLS_PER_TURN}).`,
      2500
    );
    return false;
  }
  used[kind] += 1;
  save(limitKey(), used);
  return true;
}

// ---------- GM action counter ----------
// Counts what the player whose turn it is does: D20 rolls, cards played, discards, refills.
// It starts again from 0 on every new turn. Only the GM's screen shows it.
function renderTracker() {
  if (tally.seq !== initiative.seq) tally = { seq: initiative.seq, n: 0 };
  $("tracker").hidden = !isGM;
  $("tracker").textContent = tally.n;
}

function countAction(seq, playerId) {
  if (!isGM || seq !== initiative.seq) return;
  const active = initiative.list.find((e) => e.id === initiative.activeId);
  if (active && active.ownerId && playerId !== active.ownerId) return; // someone else's reaction
  if (tally.seq !== initiative.seq) tally = { seq: initiative.seq, n: 0 };
  tally.n += 1;
  save(TALLY_KEY, tally);
  renderTracker();
}

// ---------- The board ----------
// Shows everything that happened in the turn you're looking at. When a turn ends the
// board starts fresh (the old turn stays in history for "Prev turn"). History is
// thrown away when a full round is complete.
function viewedTurn() {
  if (viewBack === 0) {
    const active = initiative.list.find((e) => e.id === initiative.activeId);
    return { seq: initiative.seq, live: true, ownerId: active && active.ownerId, ownerName: active && active.ownerName };
  }
  const h = initiative.history[initiative.history.length - viewBack];
  return { seq: h.seq, live: false, name: h.name, ownerId: h.ownerId, ownerName: h.ownerName };
}

// The board has two halves:
//   lower = what the player whose turn it is plays
//   upper = reaction cards played by everyone else
// (If we don't know who owns the token, everything goes in the lower half.)
function isReaction(msg, view) {
  return !!(view.ownerId && msg.playerId && msg.playerId !== view.ownerId);
}

// A played card (or D20 roll) on the board: a small card showing the die and the number.
// New ones flash silver and their number rapidly counts up to the result.
function renderPlayedCard(msg, animate) {
  const el = document.createElement("div");
  el.className = "played" + (msg.card ? "" : " d20");
  if (msg.kind && CARDS[msg.kind]) el.dataset.group = CARDS[msg.kind].group;
  el.title = `${msg.who}: ${msg.label} = ${msg.total}` + (msg.rolls && (msg.rolls.length > 1 || msg.bonus) && !msg.fusion ? ` (${msg.rolls.join(" + ")}${msg.bonus ? ` +${msg.bonus} ${msg.bonusNote || ""}` : ""})` : "");
  if (msg.id) el.dataset.id = msg.id;
  if (msg.fusion) el.classList.add("fused");
  if (msg.perfect) el.classList.add("perfect");
  if (msg.counter) el.classList.add("counter");
  if (isShield(msg, viewedTurn())) el.classList.add("shield"); // shown as a white shield with the number inside
  const die = document.createElement("div");
  die.className = "die";
  die.textContent = msg.short || (CARDS[msg.kind] && CARDS[msg.kind].abbr) || msg.label;
  const num = document.createElement("div");
  num.className = "num";
  const who = document.createElement("div");
  who.className = "who";
  who.textContent = msg.who;
  el.append(die, num, who);
  if (animate) {
    el.classList.add(msg.card ? "enter-card" : "enter");
    // a D10 that rolled 10 flashes silver and keeps counting with its extra roll(s)
    const stages = [];
    if (!msg.fusion && msg.rolls) msg.rolls.reduce((sum, r) => (stages.push(sum + r), sum + r), 0);
    const rerolls = stages.length;
    if (msg.bonus && stages.length) stages[stages.length - 1] = msg.total; // the Auxiliary bonus is counted in with the last roll
    countStages(num, el, stages.length > 1 ? stages : [msg.total], rerolls).then(() => {
      if (msg.perfect) { void el.offsetWidth; el.classList.add("boom"); } // perfect defense: silver flash
    });
  } else {
    num.textContent = msg.total;
  }
  return el;
}

// Makes a number rise quickly from 0 up to its final value (fast at first, then settling)
function countUp(el, target, ms = 700, from = 0) {
  return new Promise((resolve) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = target; return resolve(); }
    const start = performance.now();
    el.textContent = String(from);
    const tick = (now) => {
      const t = Math.min(1, (now - start) / ms);
      el.textContent = t < 1 ? Math.round(from + (target - from) * (1 - Math.pow(1 - t, 3))) : target;
      if (t < 1) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
}

async function countStages(num, tile, stages, boomCount = stages.length) {
  let from = 0;
  for (let i = 0; i < stages.length; i++) {
    if (i > 0) {
      tile.classList.remove("boom");
      void tile.offsetWidth;
      tile.classList.add("boom"); // silver flash: rolled a 10, rolling again
      await new Promise((r) => setTimeout(r, 450));
    }
    await countUp(num, stages[i], 600, from);
    from = stages[i];
  }
}

// A Defense played on the main stage (against a counter attack) is a shield in the corner, not a card
const isShield = (msg, view) => !!(msg.card && CARDS[msg.kind] && CARDS[msg.kind].defendsCounter && !isReaction(msg, view));

function addToPane(msg, view, animate) {
  const pane = $(isShield(msg, view) ? "shields" : isReaction(msg, view) ? "board-top" : "board-bottom");
  pane.append(renderPlayedCard(msg, animate));
  pane.scrollTop = pane.scrollHeight;
}

function renderBoard() {
  const view = viewedTurn();
  $("board-top").innerHTML = "";
  $("board-bottom").innerHTML = "";
  $("shields").innerHTML = "";
  board.filter((m) => m.seq === view.seq).forEach((m) => addToPane(m, view, false));

  const active = initiative.list.find((e) => e.id === initiative.activeId);
  const owner = view.ownerName ? ` · ${view.ownerName}` : "";
  $("turn-line").textContent = view.live
    ? active
      ? `Turn: ${active.name} (${active.value})${owner}`
      : initiative.list.length ? "Press Start round" : ""
    : `Round ${initiative.round} · ${view.name}'s turn (${viewBack} back)${owner}`;
  $("board-live").hidden = view.live;
  clearTimeout(damageTimer); // a late update from the previous turn must not repaint the counter
  shownDamage = 0;
  shownCounter = 0;
  renderDamage(false);
}

// ---------- Damage counter (centre of the board) ----------
// Attack cards add up; Defense cards take their result off. A perfect Defense (rolled 10) negates it all.
function damageFor(seq) {
  const tiles = board.filter((m) => m.seq === seq && m.card && CARDS[m.kind] && !m.counter); // counter attacks are counted separately
  const defenses = tiles.filter((m) => CARDS[m.kind].defends && m.reaction); // reaction Defense cuts the damage
  if (defenses.some((m) => m.perfect)) return { value: 0, negated: true };
  const sum = (list, test) => list.filter((m) => test(CARDS[m.kind])).reduce((total, m) => total + m.total, 0);
  return { value: Math.max(0, sum(tiles, (c) => c.attack) - sum(defenses, (c) => c.defends)), negated: false };
}

// The Counter Attack (a reaction Finesse, fused or not): its own total, left of the line
function counterFor(seq) {
  const tiles = board.filter((m) => m.seq === seq && m.card && m.counter);
  if (!tiles.length) return null;
  // the turn owner's Defense (main stage) cuts the counter attack; a perfect one negates it
  const mine = board.filter((m) => m.seq === seq && m.card && m.kind === "defense" && !m.reaction);
  if (mine.some((m) => m.perfect)) return { value: 0 };
  return { value: Math.max(0, tiles.reduce((t, m) => t + m.total, 0) - mine.reduce((t, m) => t + m.total, 0)) };
}

let shownCounter = 0;
let shownDamage = 0;
let damageTimer = null;
function scheduleDamage() { // after the new tile finishes counting up
  clearTimeout(damageTimer);
  damageTimer = setTimeout(() => renderDamage(true), 750);
}
function renderDamage(animate) {
  const { value, negated } = damageFor(viewedTurn().seq);
  const box = $("damage");
  const num = box.querySelector(".dmg-num");
  box.classList.toggle("negated", negated);
  if (animate && !negated && value !== shownDamage) countUp(num, value, 450, shownDamage);
  else num.textContent = negated ? "0" : value;
  shownDamage = value;
  const counter = counterFor(viewedTurn().seq);
  const badge = $("counter-badge");
  const cnum = badge.querySelector(".ctr-num");
  badge.hidden = !counter;
  if (counter) {
    if (animate && counter.value !== shownCounter) countUp(cnum, counter.value, 450, shownCounter);
    else cnum.textContent = counter.value;
  }
  shownCounter = counter ? counter.value : 0;
}

// Forget rolls from turns that are no longer in the live turn or this round's history
function pruneBoard() {
  const keep = new Set([initiative.seq, ...initiative.history.map((h) => h.seq)]);
  board = board.filter((m) => keep.has(m.seq));
  save(BOARD_KEY, board.slice(-BOARD_LIMIT));
}

// Show a new roll AND remember it (so it's still there if you hide/show the bar)
function addToBoard(msg) {
  const bumped = bumpBase(msg); // other Base cards on the stage each gain +1
  board.push(msg);
  board = board.slice(-BOARD_LIMIT);
  save(BOARD_KEY, board);
  if (viewBack === 0 && msg.seq === initiative.seq) {
    addToPane(msg, viewedTurn(), true); // only the new card animates
    if (CARDS[msg.kind] && CARDS[msg.kind].bonusPerBasePlay && msg.baseBonus) {
      // the new Base and the ones already there flash their gain together
      setTimeout(() => [{ id: msg.id, delta: msg.baseBonus }, ...bumped].forEach(({ id, delta }) => {
        const el = document.querySelector(`.played[data-id="${id}"]`);
        if (!el) return;
        const n = el.querySelector(".num");
        const m = board.find((x) => x.id === id);
        if (m && n) n.textContent = m.total;
        flashPlus(el, delta);
      }), 650);
    }
    scheduleDamage(); // after the tile finishes counting up
    if (msg.perfect) showToast("Perfect defense! All damage is negated.", 2500);
  }
  if (msg.card && msg.playerId === myId) scheduleFusion();
  refreshHandLock();
}

// Every time a Base card is played, each Base card already on that stage gains +1 (everyone does the same sum)
function bumpBase(msg) {
  const def = CARDS[msg.kind];
  if (!def || !def.bonusPerBasePlay || msg.reaction) return [];
  const view = { ownerId: (initiative.list.find((e) => e.id === initiative.activeId) || {}).ownerId };
  const side = isReaction(msg, view);
  const hit = board.filter((m) => m.seq === msg.seq && m.card && m.kind === msg.kind && isReaction(m, view) === side);
  // every Base on the stage (the new one too) gets +1 for EACH Base on the stage
  const n = hit.length + 1;
  if (!msg.baseBonus) return [];
  return hit.map((m) => {
    const delta = n - (m.baseBonus || 0);
    m.total += delta; m.bonus = (m.bonus || 0) + delta; m.baseBonus = n; m.bonusNote = "Base";
    return { id: m.id, delta };
  });
}

function flashPlus(el, delta = 1) {
  const p = document.createElement("span");
  p.className = "plus-one";
  p.textContent = `+${delta}`;
  el.append(p);
  setTimeout(() => p.remove(), 1000);
}

// ---------- Board space ----------
// Each stage of the board (upper = reactions, lower = the current turn) holds up to 5 cards.
// You play onto the lower stage on your own turn, and onto the upper stage otherwise.
function myStageIsReaction() {
  const active = initiative.list.find((e) => e.id === initiative.activeId);
  return !!(active && active.ownerId && active.ownerId !== myId);
}

function myStageCount() {
  const view = { ownerId: (initiative.list.find((e) => e.id === initiative.activeId) || {}).ownerId };
  const reaction = myStageIsReaction();
  // shields (main-stage Defense) don't take up board space
  return board.filter((m) => m.seq === initiative.seq && isReaction(m, view) === reaction && !isShield(m, view)).length;
}

const boardFull = () => myStageCount() >= BOARD_CARD_LIMIT;

// Would this kind of card fuse with something already on the board?
function wouldFuse(kind) {
  const hyp = { id: "__new", handNo, card: true, seq: initiative.seq, playerId: myId, who: playerName, kind, total: 1, reaction: myStageIsReaction() };
  const plan = planFusion([...board, hyp], initiative.seq, myId, handNo);
  return !!plan && plan.removeIds.includes("__new");
}

// Defense can only be played as a reaction; a full board only takes cards that fuse
// Why a card can't be played right now ("" = it can)
function playBlock(kind) {
  const def = CARDS[kind];
  if (notInInitiative()) return "You are not in the initiative, so you can't play cards this round.";
  const reaction = myStageIsReaction();
  const counterAgainstMe = board.some((m) => m.card && m.seq === initiative.seq && m.counter && m.playerId !== myId);
  if (def.reactionOnly && !reaction && !(def.defendsCounter && counterAgainstMe)) return `${def.name} can only be played as a reaction, or on your turn once an opponent counter attacks.`;
  const mineC = counterStats(myId);
    if (reaction && def.counter) {
    if (mineC.finesse >= MAX_STACK) return "Your counter attack already has 3 Finesse.";
  } else if (reaction && def.counterJoin) {
    if (mineC.finesse < MAX_STACK || mineC.precision) return `${def.name} can only join your own 3×Finesse counter attack.`;
  } else if (def.turnOnly && reaction) return `${def.name} can only be played on your own turn.`;
  if (reaction && def.reactionNeedsDefense && !board.some((m) => m.card && m.seq === initiative.seq && m.reaction && m.kind === "defense" && (m.bases || 0) < MAX_STACK)) {
    return `${def.name} can only be played as a reaction when a Defense card (with room for it) is on the board.`;
  }
  // Each player may have ONE Defense (stackable up to 3×) and ONE Counter Attack (Finesse, stackable) on the reaction board.
  if (kind === "defense" && !isGM && defenseCount(myId) >= MAX_STACK) return "Your Defense already has 3 cards.";
  // any other card shares a single one-card allowance. The GM can fill the whole stage.
  if (reaction && !isGM && !slotKind(def, kind) && !def.reactionNeedsDefense && reactionDrops() >= REACTION_CARDS_PER_PLAYER) {
    return `You can only play ${REACTION_CARDS_PER_PLAYER} card as a reaction (Base cards joining a Defense don't count).`;
  }
  return "";
}
const reactionBlocked = (kind) => !!playBlock(kind);
const canPlay = (kind) => !reactionBlocked(kind) && (!boardFull() || wouldFuse(kind) || !!CARDS[kind].breaksBoardLimit);

const slotKind = (def, kind) => kind === "defense" || def.counter || def.counterJoin; // these have their own allowance
// How many Defense cards a player has deployed (stacked or fused with Base cards)
function defenseCount(playerId) {
  return board.filter((m) => m.card && m.seq === initiative.seq && m.kind === "defense" && m.playerId === playerId)
    .reduce((n, m) => n + (m.fusion === "defense-base" ? m.dcount : m.count || 1), 0);
}

// How much of a Counter Attack a player has on the board (waiting cards count too)
function counterStats(playerId) {
  const out = { any: false, finesse: 0, precision: 0 };
  board.filter((m) => m.card && m.seq === initiative.seq && m.counter && m.playerId === playerId).forEach((m) => {
    out.any = true;
    if (m.fusion === "precision") { out.finesse += 3; out.precision += 1; }
    else if (m.kind === "precision") out.precision += 1;
    else if (m.fusion === "stack-finesse") out.finesse += m.count || 0;
    else if (m.kind === "finesse") out.finesse += 1;
  });
  return out;
}

function reactionDrops() {
  if (used.seq !== initiative.seq) used = { seq: initiative.seq, discard: 0, refill: 0 };
  return used.react || 0;
}
function countReactionDrop() {
  reactionDrops();
  used.react = (used.react || 0) + 1;
  save(limitKey(), used);
}

// Greys out what can't be played (full board), except cards that can still fuse
// Once a round is running, a player who has no token in the initiative can't play cards (the GM always can)
function notInInitiative() {
  return !isGM && !!initiative.activeId && !initiative.list.some((e) => e.ownerId === myId);
}

function refreshHandLock() {
  const slots = $("hand").children;
  hand.forEach((card, i) => {
    if (slots[i] && card) slots[i].classList.toggle("locked", !canPlay(card.kind));
  });
  $("d20").classList.toggle("locked", boardFull() || notInInitiative());
}

// ---------- Fusion ----------
// A moment after you play a card, cards that can fuse (see fusion.js) merge into one.
// Only the player who played the cards decides; everybody else just receives the result.
let fusionTimer = null;
function scheduleFusion() {
  clearTimeout(fusionTimer);
  fusionTimer = setTimeout(runFusion, FUSION_WAIT_MS - FUSION_PULSE_MS);
}

function runFusion() {
  const plan = planFusion(board, initiative.seq, myId, handNo);
  if (!plan) return;
  // the cards about to merge pulse for a moment
  plan.removeIds.forEach((id) => {
    const el = document.querySelector(`.played[data-id="${id}"]`);
    if (el) el.classList.add("fusing");
  });
  setTimeout(async () => {
    const again = planFusion(board, initiative.seq, myId, handNo); // still valid?
    if (!again || again.tile.label !== plan.tile.label) return renderBoard();
    await OBR.broadcast.sendMessage(CHAT_CHANNEL, { type: "fuse", ...again }, { destination: "ALL" });
    rewardCard(again.tile.label, again.tile.reward);
  }, FUSION_PULSE_MS);
}

// Everyone: swap the old cards for the fused one
function applyFuse(data) {
  const gone = new Set(data.removeIds);
  board = board.filter((m) => !gone.has(m.id));
  board.push(data.tile);
  save(BOARD_KEY, board.slice(-BOARD_LIMIT));
  if (viewBack === 0 && data.tile.seq === initiative.seq) {
    document.querySelectorAll(".played").forEach((el) => gone.has(el.dataset.id) && el.remove());
    addToPane(data.tile, viewedTurn(), true);
    scheduleDamage();
  }
  if (data.direct) countAction(data.tile.seq, data.tile.playerId); // played straight into a fusion
  refreshHandLock();
  if (data.tile.playerId === myId || data.tile.fuserId === myId) scheduleFusion(); // maybe the new card can fuse again (D6 + 3D3)
}

// A fusion gives the fuser one random card
function rewardCard(label, want = 1) {
  if (want <= 0) return; // the cards in this fusion already paid for their draws
  const slots = [];
  hand.forEach((c, i) => { if (!c && slots.length < want) slots.push(i); });
  if (!slots.length) {
    showToast("Fusion! But your hand is full, so no card was drawn.", 2500);
    return;
  }
  slots.forEach((s) => { hand[s] = { id: crypto.randomUUID(), kind: randomCardKind() }; });
  save(handKey, hand);
  renderHand(new Set(slots));
  announceHand("fuse", label, slots.length);
}

// +1 for every Auxiliary card on the stage you are playing onto (the card itself counts)
function auxiliaryBonus() {
  const view = { ownerId: (initiative.list.find((e) => e.id === initiative.activeId) || {}).ownerId };
  const reaction = myStageIsReaction();
  const onStage = board.filter(
    (m) => m.seq === initiative.seq && m.card && CARDS[m.kind] && CARDS[m.kind].group === "aux" && isReaction(m, view) === reaction
  );
  return onStage.reduce((sum, m) => sum + (m.count || 1), 0) + 1;
}

function buildMessage(label, kind, card) {
  const def = card ? CARDS[kind] : null;
  const sides = def ? def.sides : 20;
  let rolls = rollDice(`1d${sides}`).rolls;
  if (def && def.explodes && rolls[0] === sides) rolls = [...rolls, 1 + Math.floor(Math.random() * (def.explodeSides || sides))]; // a 10 adds one more roll (1D5 for Strike)
  const reaction = myStageIsReaction();
  let bonus = 0;
  let bonusNote = "";
  if (def && def.bonusPerAux) { bonus = auxiliaryBonus(); bonusNote = "Auxiliary"; }
  let baseBonus = 0;
  if (def && def.bonusPerBasePlay && !reaction && myStageCount() > 0) {
    // +1 for each Base on the stage, counting this one
    const view = { ownerId: (initiative.list.find((e) => e.id === initiative.activeId) || {}).ownerId };
    baseBonus = board.filter((m) => m.seq === initiative.seq && m.card && m.kind === kind && isReaction(m, view) === reaction).length + 1;
    bonus += baseBonus; bonusNote = "Base";
  } // no +1 when it is the only card there
  if (def && def.bonusWhenFull && !reaction && myStageCount() >= BOARD_CARD_LIMIT - 1) { bonus += def.bonusWhenFull; bonusNote = bonusNote ? bonusNote + " + Board full" : "Board full"; }
  const perfect = !!(def && def.perfectOn && rolls[0] === def.perfectOn); // perfect defense
  return {
    id: crypto.randomUUID(),
    kind: card ? kind : "d20",
    who: playerName,
    playerId: myId, // who played it (decides upper or lower half of the board)
    icon: "🎲",
    label,
    formula: `1d${sides}`,
    rolls,
    bonus,
    bonusNote,
    baseBonus,
    perfect,
    mod: 0,
    statLabel: "",
    statBonus: 0,
    total: rolls.reduce((a, b) => a + b, 0) + bonus,
    seq: initiative.seq, // which turn this belongs to
    card, // played from a hand (gets the card-play animation)
    handNo, // which of the GM's two hands it came from (fusion only joins cards from the same hand)
    reaction, // played onto the reaction stage
    counter: reaction && !!(def && (def.counter || def.counterJoin)), // a Counter Attack
    count: 1,
  };
}

async function postRoll(label, kind, card = false) {
  const msg = buildMessage(label, kind, card);
  viewBack = 0; // always jump to the live board when you act
  // Board full: a card that can fuse goes straight into the fusion instead of getting a tile
  if (card && boardFull()) {
    const plan = planFusion([...board, msg], initiative.seq, myId, handNo);
    if (plan && plan.removeIds.includes(msg.id)) {
      const removeIds = plan.removeIds.filter((id) => id !== msg.id);
      await OBR.broadcast.sendMessage(CHAT_CHANNEL, { type: "fuse", direct: true, removeIds, tile: plan.tile }, { destination: "ALL" });
      rewardCard(plan.tile.label, plan.tile.reward);
      return;
    }
  }
  // "ALL" = show for me and send to everyone else in the room
  await OBR.broadcast.sendMessage(CHAT_CHANNEL, msg, { destination: "ALL" });
}

// ---------- D20 and your hand of cards ----------
// Everyone sees a short announcement when somebody discards or refills their hand.
function announceHand(kind, detail, drew = 1) {
  OBR.broadcast.sendMessage(NOTICE_CHANNEL, { who: playerName, kind, detail, drew, seq: initiative.seq, playerId: myId }, { destination: "ALL" }).catch(() => {});
}

// Hand announcements pop up in the bottom-right corner of the Owlbear screen for 4 seconds
function showNotice(n) {
  if (n.kind === "clearboard") { // the GM wiped this turn's board (initiative untouched)
    board = board.filter((m) => m.seq !== n.seq);
    save(BOARD_KEY, board);
    renderBoard();
    refreshHandLock();
    showToast(`${n.who} cleared the board.`, 2500);
    return;
  }
  if (n.kind === "wipe") { // the GM discarded every hand (not a player action, doesn't use up discards)
    hand.forEach((c, i) => c && removeCard(i, "ashing"));
    showToast(`${n.who} discarded everyone's hands.`, 4000);
    return;
  }
  if (n.kind !== "fuse") countAction(n.seq, n.playerId); // fusing is not a player action
  showToast(
    n.kind === "refill"
      ? `${n.who} refilled their hand (${n.detail} new)`
      : n.kind === "fuse"
        ? `${n.who} fused ${n.detail} and drew ${n.drew > 1 ? n.drew + " cards" : "a card"}`
        : `${n.who} discarded a ${n.detail} card`,
    4000
  );
}

function drawCards() {
  if (!hand.some((c) => !c)) return; // nothing to fill
  if (!useLimit("refill")) return;
  let drawn = 0;
  const fresh = new Set();
  hand = hand.map((c, i) => {
    if (c) return c;
    drawn += 1;
    fresh.add(i);
    return { id: crypto.randomUUID(), kind: randomCardKind(PRIORITY[priorityMode()]) };
  });
  if (drawn === 0) return;
  save(handKey, hand);
  renderHand(fresh);
  announceHand("refill", drawn);
}

// Takes a card out of the hand with a little animation:
//   "flash"  = played: flashes silver and fades out fast
//   "ashing" = discarded: crumbles into ashes
function removeCard(i, effect) {
  hand[i] = null;
  save(handKey, hand);
  const slot = $("hand").children[i];
  if (!slot) return renderHand();
  slot.disabled = true;
  slot.classList.add(effect);
  if (effect === "ashing") scatterAsh(slot);
  setTimeout(renderHand, effect === "flash" ? 450 : 1150);
}

// Adds a cloud of tiny grey specks that drift down and fade, over the crumbling card
function scatterAsh(slot) {
  const w = slot.clientWidth, h = slot.clientHeight;
  for (let k = 0; k < 36; k++) {
    const p = document.createElement("span");
    const size = 2 + Math.random() * 4;
    p.className = "ash";
    p.style.width = `${size}px`;
    p.style.height = `${size * (0.6 + Math.random() * 0.8)}px`;
    p.style.left = `${Math.random() * (w - size)}px`;
    p.style.top = `${Math.random() * (h - size)}px`;
    p.style.setProperty("--dx", `${(Math.random() - 0.5) * 36}px`);
    p.style.setProperty("--dy", `${14 + Math.random() * 46}px`);
    p.style.setProperty("--r", `${(Math.random() - 0.5) * 360}deg`);
    p.style.setProperty("--t", `${0.7 + Math.random() * 0.6}s`);
    p.style.setProperty("--delay", `${Math.random() * 0.3}s`);
    slot.append(p);
  }
}

function renderHand(fresh = new Set()) {
  const box = $("hand");
  box.innerHTML = "";
  hand.forEach((card, i) => {
    const slot = document.createElement("button");
    slot.type = "button";
    if (!card) {
      slot.className = "card empty";
      slot.disabled = true;
      slot.title = "Empty slot. Right-click the D20 to draw.";
    } else {
      slot.className = fresh.has(i) ? "card dealt" : "card";
      // newly dealt cards appear one after another, left to right
      if (fresh.has(i)) slot.style.animationDelay = `${[...fresh].sort((a, b) => a - b).indexOf(i) * DEAL_STAGGER_MS}ms`;
      const def = CARDS[card.kind];
      slot.dataset.group = def.group;
      slot.title = `${def.name} (1D${def.sides}). ${def.info}\nLeft-click: play it (uses it up). Right-click: discard it.`;
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = def.abbr;
      const die = document.createElement("span");
      die.className = "dice";
      die.textContent = `1D${def.sides}`;
      slot.append(name, die);
      slot.onclick = () => {
        if (slot.disabled) return;
        const why = playBlock(card.kind);
        if (why) {
          showToast(why, 2500);
          return;
        }
        if (!canPlay(card.kind)) {
          showToast(`The board is full (${BOARD_CARD_LIMIT} cards).`, 2000);
          return;
        }
        if (myStageIsReaction() && !def.reactionNeedsDefense && !slotKind(def, card.kind)) countReactionDrop();
        removeCard(i, "flash"); // cards are used up when played
        postRoll(def.name, card.kind, true);
      };
      slot.oncontextmenu = (e) => {
        e.preventDefault();
        if (slot.disabled) return;
        if (!useLimit("discard")) return;
        removeCard(i, "ashing");
        announceHand("discard", CARDS[card.kind].name);
      };
    }
    box.append(slot);
  });
  refreshHandLock();
}

// ---------- Refill priority (button under the D20) ----------
// Only refills (right-click D20) use it. Cards drawn from fusions are always random.
const PRIORITY_KEY = `${NS}/my-priority`;
const PRIORITY = { offense: ["strike", "finesse"], defense: ["defense", "base"], neutral: [] };
const PRIORITY_ORDER = ["offense", "defense", "neutral"];
const PRIORITY_NAMES = { offense: "Offensive (Strike and Finesse)", defense: "Defensive (Defense and Base)", neutral: "Neutral (random)" };
const priorityMode = () => (PRIORITY[load(PRIORITY_KEY, "neutral")] ? load(PRIORITY_KEY, "neutral") : "neutral");

function renderPriority() {
  const mode = priorityMode();
  document.querySelectorAll("#priority svg").forEach((icon) => icon.classList.toggle("on", icon.dataset.mode === mode));
}

function setupHandControls() {
  renderPriority();
  $("priority").onclick = () => {
    const next = PRIORITY_ORDER[(PRIORITY_ORDER.indexOf(priorityMode()) + 1) % PRIORITY_ORDER.length];
    save(PRIORITY_KEY, next);
    renderPriority();
    showToast(`Refill priority: ${PRIORITY_NAMES[next]}`, 1500);
  };
  const d20 = $("d20");
  d20.onclick = () => {
    if (notInInitiative()) return showToast("You are not in the initiative.", 2000);
    if (boardFull()) return showToast(`The board is full (${BOARD_CARD_LIMIT} cards).`, 2000);
    postRoll("D20", "d20", false);
  };
  d20.oncontextmenu = (e) => {
    e.preventDefault();
    drawCards();
  };
}

// ---------- Stat sheet ----------
function renderStats() {
  const box = $("stats");
  box.innerHTML = "";
  STAT_NAMES.forEach((name) => {
    const wrap = document.createElement("div");
    wrap.className = "stat";

    const label = document.createElement("label");
    label.textContent = name;
    label.htmlFor = `stat-${name}`;

    const input = document.createElement("input");
    input.type = "number";
    input.id = `stat-${name}`;
    input.min = "0";
    input.max = "99";
    input.value = stats[name];
    input.onchange = () => {
      let v = Math.round(Number(input.value));
      if (!Number.isFinite(v)) v = 0;
      v = Math.max(0, Math.min(99, v));
      stats[name] = v;
      input.value = v;
      save(STATS_KEY, stats);
    };

    wrap.append(label, input);
    box.append(wrap);
  });
}

// ---------- Start ----------
OBR.onReady(async () => {
  playerName = await OBR.player.getName();
  myId = OBR.player.id || "";
  try { isGM = (await OBR.player.getRole()) === "GM"; } catch {}
  renderInitiative();

  // Load shared initiative and keep it in sync
  const meta = await OBR.room.getMetadata();
  if (meta[INIT_KEY]) initiative = normalize(meta[INIT_KEY]);
  OBR.room.onMetadataChange((m) => {
    if (m[INIT_KEY]) {
      initiative = normalize(m[INIT_KEY]);
      pruneBoard();
      renderInitiative();
    }
  });

  // One hand per player (so two players in one browser don't share cards)
  handBase = handKey = `${HAND_KEY}/${OBR.player.id || ""}`;
  hand = loadHand();
  renderHandTag();
  OBR.broadcast.onMessage(NOTICE_CHANNEL, (event) => showNotice(event.data));

  // Receive chat messages
  OBR.broadcast.onMessage(CHAT_CHANNEL, (event) => {
    if (event.data.type === "fuse") return applyFuse(event.data);
    addToBoard(event.data);
    countAction(event.data.seq, event.data.playerId);
  });

  setupTabs();
  setupInitiativeControls();
  setupHandControls();
  renderInitiative();
  renderTracker();
  renderHand();
  renderStats();
});
