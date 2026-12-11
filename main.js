// Combat Hotbar - starter extension for Owlbear Rodeo
// Loads the official Owlbear SDK straight from the web (no install needed).
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { LIB_KEY, rollDice, buildMessage, renderMessage, makeIcon, playSound, typeLabel } from "./actions.js?v=11";
import { isStripWanted, setStripWanted, hideAll, listenForToggle, announce } from "./bar.js?v=11";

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
const ACTIONS_KEY = `${NS}/my-actions`;  // saved on YOUR browser only
const STATS_KEY = `${NS}/my-stats`;      // saved on YOUR browser only
const ITEMS_KEY = `${NS}/my-items`;      // saved on YOUR browser only
const CHAT_KEY = `${NS}/my-chat`;        // last few rolls, so hiding the bar doesn't wipe them
const CHAT_HISTORY_LIMIT = 40;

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

// ---------- Starter data (only used the very first time) ----------
const DEFAULT_ACTIONS = [
  { id: "a1", icon: "⚔️", name: "Attack", formula: "1d20+5", stat: "", gif: "" },
  { id: "a2", icon: "💥", name: "Damage", formula: "2d6+3", stat: "", gif: "" },
  { id: "a3", icon: "🛡️", name: "Defend", formula: "1d12", stat: "", gif: "" },
];

const DEFAULT_ITEMS = [
  { id: "i1", icon: "🗡️", name: "Iron Sword", formula: "1d6", stat: "STR", gif: "", equipped: false },
  { id: "i2", icon: "🏹", name: "Short Bow", formula: "1d6", stat: "AGI", gif: "", equipped: false },
];

// ---------- State ----------
let initiative = { round: 1, turn: 0, list: [] }; // list = [{ id, name, value, tokenId? }]
let myActions = loadList(ACTIONS_KEY, DEFAULT_ACTIONS);
let library = []; // the GM's action library (World Formula panel), shared by the room
let items = loadList(ITEMS_KEY, DEFAULT_ITEMS);
let stats = loadStats();
let playerName = "Player";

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

function showError(id, text) {
  $(id).textContent = text;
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
  await OBR.room.setMetadata({ [INIT_KEY]: initiative });
}

// The list of portraits itself lives in the narrow strip (initiative.js).
// Here we only show the round and whose turn it is.
function renderInitiative() {
  $("round").textContent = `Round ${initiative.round}`;
  const current = initiative.list[initiative.turn];
  $("turn-line").textContent = current
    ? `Turn: ${current.name} (${current.value})`
    : "No one in the initiative yet.";
}

// Add people, keep the list sorted (highest first) and keep the same person's turn
function addEntries(entries) {
  const activeId = initiative.list[initiative.turn] && initiative.list[initiative.turn].id;
  initiative.list.push(...entries);
  initiative.list.sort((a, b) => b.value - a.value);
  if (activeId) {
    const i = initiative.list.findIndex((e) => e.id === activeId);
    initiative.turn = i >= 0 ? i : 0;
  }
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
    if (fresh.length === 0 && (manual === null || existing.length === 0)) {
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
      }))
    );
    box.value = "";
  } catch (e) {
    showError("init-error", "Couldn't read the map: " + (e && e.message ? e.message : e));
  }
}

function setupInitiativeControls() {
  $("init-tokens").onclick = addSelectedTokens;

  $("next-turn").onclick = () => {
    if (initiative.list.length === 0) return;
    initiative.turn += 1;
    if (initiative.turn >= initiative.list.length) {
      initiative.turn = 0;
      initiative.round += 1;
    }
    saveInitiative();
  };

  $("init-clear").onclick = () => {
    initiative = { round: 1, turn: 0, list: [] };
    saveInitiative();
  };
}

// ---------- Chat log ----------
function renderChatMessage(msg) {
  const log = $("chat-log");
  log.append(renderMessage(msg));
  log.scrollTop = log.scrollHeight;
}

// Show a new roll AND remember it (so it's still there if you hide/show the bar)
function addChat(msg) {
  renderChatMessage(msg);
  const history = loadList(CHAT_KEY, []);
  history.push(msg);
  save(CHAT_KEY, history.slice(-CHAT_HISTORY_LIMIT));
}

// ---------- Hotbar ----------
// The hotbar shows your equipped items first, then your own custom actions.
function renderActions() {
  const box = $("actions");
  box.innerHTML = "";

  const equipped = items.filter((i) => i.equipped).map((i) => ({ ...i, fromItem: true }));
  // Entries added from the library point at the library action (so GM edits show up live)
  const fromLibrary = myActions
    .filter((r) => r.libId)
    .map((r) => {
      const lib = library.find((l) => l.id === r.libId);
      return lib ? { ...lib, id: r.id, fromLibrary: true } : null;
    })
    .filter(Boolean);
  const own = myActions.filter((r) => !r.libId);
  const everything = [...equipped, ...fromLibrary, ...own];

  everything.forEach((a) => {
    const btn = document.createElement("button");
    btn.className = a.fromItem ? "action item" : "action";
    const bonus = a.stat ? ` + ${a.stat}` : "";
    btn.title = a.fromLibrary ? `${a.name} (${typeLabel(a.type)}: ${a.formula}${bonus})` : `${a.name} (${a.formula}${bonus})`;
    btn.append(makeIcon(a.icon));

    const label = document.createElement("small");
    label.textContent = a.name;
    btn.append(label);

    const del = document.createElement("button");
    del.className = "del";
    del.textContent = "✕";
    del.title = a.fromItem ? "Unequip" : "Delete action";
    del.onclick = (e) => {
      e.stopPropagation();
      if (a.fromItem) {
        const it = items.find((o) => o.id === a.id);
        if (it) it.equipped = false;
        save(ITEMS_KEY, items);
        renderInventory();
      } else {
        myActions = myActions.filter((o) => o.id !== a.id);
        save(ACTIONS_KEY, myActions);
      }
      renderActions();
    };
    btn.append(del);

    btn.onclick = () => useAction(a);
    box.append(btn);
  });
}

async function useAction(a) {
  if (a.fromLibrary) {
    const msg = buildMessage(a, stats, playerName);
    if (msg) await OBR.broadcast.sendMessage(CHAT_CHANNEL, msg, { destination: "ALL" });
    return;
  }
  const result = rollDice(a.formula);
  if (!result) return;
  const bonus = a.stat ? stats[a.stat] || 0 : 0;
  const msg = {
    who: playerName,
    icon: a.icon,
    label: a.name,
    formula: a.formula,
    gif: a.gif,
    rolls: result.rolls,
    mod: result.mod,
    statLabel: a.stat || "",
    statBonus: bonus,
    total: result.total + bonus,
  };
  // "ALL" = show for me and send to everyone else in the room
  await OBR.broadcast.sendMessage(CHAT_CHANNEL, msg, { destination: "ALL" });
}

// "+ Add action" only offers actions from the GM's World Formula library.
function renderPicker() {
  const select = $("lib-pick");
  const have = new Set(myActions.filter((r) => r.libId).map((r) => r.libId));
  const choices = library.filter((l) => !have.has(l.id));
  select.innerHTML = "";
  choices.forEach((l) => {
    const o = document.createElement("option");
    o.value = l.id;
    o.textContent = `${l.name}  (${typeLabel(l.type)})`;
    select.append(o);
  });
  $("lib-add").disabled = choices.length === 0;
  $("lib-empty").textContent =
    library.length === 0
      ? "No actions in the library yet. The GM makes them in the World Formula panel."
      : choices.length === 0 ? "You've added every action in the library." : "";
}

function setupActionPicker() {
  $("lib-add").onclick = () => {
    const id = $("lib-pick").value;
    if (!id) return;
    myActions.push({ id: crypto.randomUUID(), libId: id });
    save(ACTIONS_KEY, myActions);
    renderActions();
    renderPicker();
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

// ---------- Inventory ----------
function renderInventory() {
  const ul = $("item-list");
  ul.innerHTML = "";

  if (items.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No items yet. Add one below.";
    ul.append(empty);
    return;
  }

  items.forEach((it) => {
    const li = document.createElement("li");
    if (it.equipped) li.className = "equipped";

    const icon = document.createElement("span");
    icon.className = "icon";
    icon.append(makeIcon(it.icon));

    const info = document.createElement("div");
    info.className = "info";
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = it.name;
    const detail = document.createElement("div");
    detail.className = "detail";
    detail.textContent = `${it.formula}${it.stat ? ` + ${it.stat}` : ""}`;
    info.append(name, detail);

    const equip = document.createElement("button");
    equip.className = it.equipped ? "equip-btn on" : "equip-btn";
    equip.textContent = it.equipped ? "Equipped" : "Equip";
    equip.onclick = () => {
      it.equipped = !it.equipped;
      save(ITEMS_KEY, items);
      renderInventory();
      renderActions();
    };

    const del = document.createElement("button");
    del.className = "x";
    del.textContent = "✕";
    del.title = "Delete item";
    del.onclick = () => {
      items = items.filter((o) => o.id !== it.id);
      save(ITEMS_KEY, items);
      renderInventory();
      renderActions();
    };

    li.append(icon, info, equip, del);
    ul.append(li);
  });
}

function setupItemForm() {
  $("item-form").onsubmit = (e) => {
    e.preventDefault();
    const formula = $("item-formula").value.trim();
    if (!rollDice(formula)) {
      showError("item-error", "Dice format should look like 1d6, 2d8+1, or d10-1");
      return;
    }
    showError("item-error", "");
    items.push({
      id: crypto.randomUUID(),
      icon: $("item-icon").value.trim(),
      name: $("item-name").value.trim(),
      formula,
      stat: $("item-stat").value,
      gif: $("item-gif").value.trim(),
      equipped: false,
    });
    save(ITEMS_KEY, items);
    renderInventory();
    $("item-form").reset();
  };
}

// ---------- Start ----------
OBR.onReady(async () => {
  playerName = await OBR.player.getName();

  // Load shared initiative and keep it in sync
  const meta = await OBR.room.getMetadata();
  if (meta[INIT_KEY]) initiative = meta[INIT_KEY];
  if (Array.isArray(meta[LIB_KEY])) library = meta[LIB_KEY];
  OBR.room.onMetadataChange((m) => {
    if (Array.isArray(m[LIB_KEY])) {
      library = m[LIB_KEY];
      renderActions();
      renderPicker();
    }
    if (m[INIT_KEY]) {
      initiative = m[INIT_KEY];
      renderInitiative();
    }
  });

  // Receive chat messages
  loadList(CHAT_KEY, []).forEach(renderChatMessage);
  OBR.broadcast.onMessage(CHAT_CHANNEL, (event) => {
    addChat(event.data);
    playSound(event.data.sound); // sound effects play for everyone
  });

  setupTabs();
  setupInitiativeControls();
  setupActionPicker();
  setupItemForm();
  renderInitiative();
  renderActions();
  renderPicker();
  renderStats();
  renderInventory();
});
