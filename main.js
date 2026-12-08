// Combat Hotbar - starter extension for Owlbear Rodeo
// Loads the official Owlbear SDK straight from the web (no install needed).
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";

// Names used to store/share data. Change "com.example" to something unique to you.
const NS = "com.example.combat";
const INIT_KEY = `${NS}/initiative`;   // shared with everyone in the room
const CHAT_CHANNEL = `${NS}/chat`;     // live messages between players
const ACTIONS_KEY = `${NS}/my-actions`; // saved on YOUR browser only

// ---------- State ----------
let initiative = { round: 1, turn: 0, list: [] }; // list = [{ id, name, value }]
let myActions = loadActions();
let playerName = "Player";

// ---------- Helpers ----------
const $ = (id) => document.getElementById(id);

function loadActions() {
  try {
    const saved = JSON.parse(localStorage.getItem(ACTIONS_KEY));
    if (Array.isArray(saved)) return saved;
  } catch {}
  // Starter examples so the bar isn't empty
  return [
    { id: "a1", icon: "⚔️", name: "Attack", formula: "1d20+5", gif: "" },
    { id: "a2", icon: "💥", name: "Damage", formula: "2d6+3", gif: "" },
    { id: "a3", icon: "🛡️", name: "Defend", formula: "1d12", gif: "" },
  ];
}

function saveActions() {
  try { localStorage.setItem(ACTIONS_KEY, JSON.stringify(myActions)); } catch {}
}

// ---------- Dice ----------
// Understands things like: d20, 2d6, 1d20+5, 3d8-2
function rollDice(formula) {
  const m = formula.replace(/\s/g, "").match(/^(\d*)d(\d+)([+-]\d+)?$/i);
  if (!m) return null;
  const count = Math.min(parseInt(m[1] || "1", 10), 50);
  const sides = parseInt(m[2], 10);
  const mod = parseInt(m[3] || "0", 10);
  if (sides < 1) return null;
  const rolls = [];
  for (let i = 0; i < count; i++) rolls.push(1 + Math.floor(Math.random() * sides));
  const total = rolls.reduce((a, b) => a + b, 0) + mod;
  return { rolls, mod, total };
}

// ---------- Initiative tracker ----------
async function saveInitiative() {
  await OBR.room.setMetadata({ [INIT_KEY]: initiative });
}

function renderInitiative() {
  $("round").textContent = `Round ${initiative.round}`;
  const ul = $("init-list");
  ul.innerHTML = "";
  initiative.list.forEach((c, i) => {
    const li = document.createElement("li");
    if (i === initiative.turn) li.className = "active";

    const num = document.createElement("span");
    num.className = "num";
    num.textContent = c.value;

    const name = document.createElement("span");
    name.className = "name";
    name.textContent = c.name;

    const x = document.createElement("button");
    x.className = "x";
    x.textContent = "✕";
    x.title = "Remove";
    x.onclick = () => {
      initiative.list = initiative.list.filter((o) => o.id !== c.id);
      if (initiative.turn >= initiative.list.length) initiative.turn = 0;
      saveInitiative();
    };

    li.append(num, name, x);
    ul.append(li);
  });
}

function setupInitiativeControls() {
  $("init-form").onsubmit = (e) => {
    e.preventDefault();
    initiative.list.push({
      id: crypto.randomUUID(),
      name: $("init-name").value.trim(),
      value: Number($("init-value").value),
    });
    initiative.list.sort((a, b) => b.value - a.value); // highest first
    $("init-form").reset();
    saveInitiative();
  };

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
function addChat(msg) {
  const log = $("chat-log");
  const div = document.createElement("div");
  div.className = "msg";

  const who = document.createElement("div");
  who.className = "who";
  who.textContent = msg.who;

  const what = document.createElement("div");
  what.className = "what";
  what.textContent = `${msg.icon} ${msg.label}`;

  const total = document.createElement("div");
  total.className = "total";
  total.textContent = msg.total;

  const detail = document.createElement("div");
  detail.className = "detail";
  const modText = msg.mod ? ` ${msg.mod > 0 ? "+" : "-"} ${Math.abs(msg.mod)}` : "";
  detail.textContent = `${msg.formula}: [${msg.rolls.join(", ")}]${modText}`;

  div.append(who, what, total, detail);

  // Only allow https image links
  if (msg.gif && msg.gif.startsWith("https://")) {
    const img = document.createElement("img");
    img.src = msg.gif;
    div.append(img);
  }

  log.append(div);
  log.scrollTop = log.scrollHeight;
}

// ---------- Hotbar ----------
function renderActions() {
  const box = $("actions");
  box.innerHTML = "";
  myActions.forEach((a) => {
    const btn = document.createElement("button");
    btn.className = "action";
    btn.title = `${a.name} (${a.formula})`;
    btn.textContent = a.icon;

    const label = document.createElement("small");
    label.textContent = a.name;
    btn.append(label);

    const del = document.createElement("button");
    del.className = "del";
    del.textContent = "✕";
    del.title = "Delete action";
    del.onclick = (e) => {
      e.stopPropagation();
      myActions = myActions.filter((o) => o.id !== a.id);
      saveActions();
      renderActions();
    };
    btn.append(del);

    btn.onclick = () => useAction(a);
    box.append(btn);
  });
}

async function useAction(a) {
  const result = rollDice(a.formula);
  if (!result) return;
  const msg = {
    who: playerName,
    icon: a.icon,
    label: a.name,
    formula: a.formula,
    gif: a.gif,
    ...result,
  };
  // "ALL" = show for me and send to everyone else in the room
  await OBR.broadcast.sendMessage(CHAT_CHANNEL, msg, { destination: "ALL" });
}

function setupActionForm() {
  $("action-form").onsubmit = (e) => {
    e.preventDefault();
    const formula = $("act-formula").value.trim();
    if (!rollDice(formula)) {
      alert("Dice format should look like 1d20+5, 2d6, or d8-1");
      return;
    }
    myActions.push({
      id: crypto.randomUUID(),
      icon: $("act-icon").value.trim(),
      name: $("act-name").value.trim(),
      formula,
      gif: $("act-gif").value.trim(),
    });
    saveActions();
    renderActions();
    $("action-form").reset();
  };
}

// ---------- Start ----------
OBR.onReady(async () => {
  playerName = await OBR.player.getName();

  // Load shared initiative and keep it in sync
  const meta = await OBR.room.getMetadata();
  if (meta[INIT_KEY]) initiative = meta[INIT_KEY];
  OBR.room.onMetadataChange((m) => {
    if (m[INIT_KEY]) {
      initiative = m[INIT_KEY];
      renderInitiative();
    }
  });

  // Receive chat messages
  OBR.broadcast.onMessage(CHAT_CHANNEL, (event) => addChat(event.data));

  setupInitiativeControls();
  setupActionForm();
  renderInitiative();
  renderActions();
});
