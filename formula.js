// World Formula panel (GM only): create the actions everyone can add to their hotbar.
// The library is saved in the room, so players see it live.
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import {
  LIB_KEY, TYPES, typeLabel, BUILTIN_SOUNDS, playSound,
  validateAction, buildMessage, renderMessage, makeIcon,
} from "./actions.js?v=11";
import { announce } from "./bar.js?v=11";

const $ = (id) => document.getElementById(id);
const STAT_NAMES = ["STR", "AGI", "GRD", "VIS", "COG", "SKI"];
const SIZE_WARNING = 14000; // Owlbear limits how much data a room can hold

let library = [];
let editingId = null;

// ----- Per-kind help text -----
const KIND = {
  dice: { formula: "Dice", ph: "e.g. 1d20+5", rules: false, damage: false, hint: "" },
  attack: { formula: "Attack roll", ph: "e.g. 1d20+5", rules: false, damage: true, hint: "" },
  table: {
    formula: "Table dice", ph: "e.g. 1d6", rules: true, damage: false,
    rulesLabel: "Table entries (one per line)",
    rulesPh: "1: The door is locked.\n2-3: A guard patrols nearby.\n4-5: https://example.com/goblin.gif\n6: Jackpot!",
    hint: "Format  roll: what to show.  Use a single number (3), a range (2-4) or  else.  The text can also be an image or GIF: an https:// link or a file in your repo (goblin.png).",
  },
  conditional: {
    formula: "Dice", ph: "e.g. 1d20+5", rules: true, damage: false,
    rulesLabel: "Conditions (checked top to bottom, the first match shows)",
    rulesPh: ">=20: Critical hit!\n<=1: Fumble!\n>=12: Hit\nelse: Miss",
    hint: "Format  condition: text.  Conditions: a number (7), a range (2-4), >=20, <=1, >10, <3, or  else.  Text can also be an image/GIF link.",
  },
};

function fillSelects() {
  $("wf-type").innerHTML = TYPES.map((t) => `<option value="${t.id}">${t.label}</option>`).join("");
  $("wf-sound").innerHTML =
    `<option value="">No sound</option>` +
    BUILTIN_SOUNDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("") +
    `<option value="custom">Custom link / file…</option>`;
}

function applyKind() {
  const k = KIND[$("wf-type").value];
  $("wf-type-hint").textContent = TYPES.find((t) => t.id === $("wf-type").value).hint;
  $("wf-formula-label").textContent = k.formula;
  $("wf-formula").placeholder = k.ph;
  $("wf-damage-row").hidden = !k.damage;
  $("wf-rules-row").hidden = !k.rules;
  $("wf-rules-hint").hidden = !k.rules;
  if (k.rules) {
    $("wf-rules-label").textContent = k.rulesLabel;
    $("wf-rules").placeholder = k.rulesPh;
    $("wf-rules-hint").textContent = k.hint;
  }
}

function applySound() {
  $("wf-sound-custom").hidden = $("wf-sound").value !== "custom";
}
const soundValue = () => ($("wf-sound").value === "custom" ? $("wf-sound-custom").value.trim() : $("wf-sound").value);

function setSound(spec) {
  const known = BUILTIN_SOUNDS.some(([v]) => v === spec);
  $("wf-sound").value = !spec ? "" : known ? spec : "custom";
  $("wf-sound-custom").value = !spec || known ? "" : spec;
  applySound();
}

// ----- Form <-> action -----
function readForm() {
  const type = $("wf-type").value;
  return {
    id: editingId || crypto.randomUUID(),
    type,
    icon: $("wf-icon").value.trim(),
    name: $("wf-name").value.trim(),
    formula: $("wf-formula").value.trim(),
    damage: type === "attack" ? $("wf-damage").value.trim() : "",
    rules: KIND[type].rules ? $("wf-rules").value : "",
    stat: $("wf-stat").value,
    gif: $("wf-gif").value.trim(),
    sound: soundValue(),
  };
}

function resetForm() {
  editingId = null;
  $("wf-form").reset();
  setSound("");
  applyKind();
  $("form-title").textContent = "New action";
  $("wf-save").textContent = "Save action";
  $("wf-cancel").hidden = true;
  $("wf-error").textContent = "";
  $("wf-preview").innerHTML = "";
}

function editAction(a) {
  editingId = a.id;
  $("wf-type").value = a.type || "dice";
  $("wf-icon").value = a.icon || "";
  $("wf-name").value = a.name || "";
  $("wf-formula").value = a.formula || "";
  $("wf-damage").value = a.damage || "";
  $("wf-rules").value = a.rules || "";
  $("wf-stat").value = a.stat || "";
  $("wf-gif").value = a.gif || "";
  setSound(a.sound || "");
  applyKind();
  $("form-title").textContent = `Editing: ${a.name}`;
  $("wf-save").textContent = "Save changes";
  $("wf-cancel").hidden = false;
  $("wf-error").textContent = "";
  $("wf-form").scrollIntoView({ block: "start" });
}

// ----- Library list -----
function renderList() {
  const ul = $("lib-list");
  ul.innerHTML = "";
  if (library.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "Nothing yet. Make your first action below.";
    ul.append(li);
    return;
  }
  library.forEach((a) => {
    const li = document.createElement("li");
    const icon = document.createElement("span");
    icon.className = "icon";
    icon.append(makeIcon(a.icon));

    const info = document.createElement("div");
    info.className = "info";
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = a.name + (a.sound ? "  🔊" : "");
    const detail = document.createElement("div");
    detail.className = "detail";
    detail.textContent = `${typeLabel(a.type)} · ${a.formula}${a.damage ? " / " + a.damage : ""}${a.stat ? " + " + a.stat : ""}`;
    info.append(name, detail);

    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.onclick = () => editAction(a);
    const del = document.createElement("button");
    del.className = "x";
    del.textContent = "✕";
    del.title = "Delete from the library";
    del.onclick = async () => {
      if (!confirm(`Delete "${a.name}" from the library? It disappears from players' hotbars too.`)) return;
      library = library.filter((o) => o.id !== a.id);
      if (editingId === a.id) resetForm();
      await persist();
    };
    li.append(icon, info, edit, del);
    ul.append(li);
  });
}

async function persist() {
  renderList();
  if (JSON.stringify(library).length > SIZE_WARNING) {
    $("wf-error").textContent = "The library is getting too big for the room to hold. Delete some actions.";
  }
  try { await OBR.room.setMetadata({ [LIB_KEY]: library }); }
  catch (e) { $("wf-error").textContent = "Couldn't save to the room: " + (e && e.message ? e.message : e); }
}

// ----- Buttons -----
function setup() {
  $("wf-type").onchange = applyKind;
  $("wf-sound").onchange = applySound;
  $("wf-sound-test").onclick = () => playSound(soundValue());

  $("wf-test").onclick = () => {
    const a = readForm();
    const err = validateAction(a);
    $("wf-error").textContent = err;
    $("wf-preview").innerHTML = "";
    if (err) return;
    const stats = Object.fromEntries(STAT_NAMES.map((s) => [s, 3])); // test uses stats of 3
    const msg = buildMessage(a, stats, "Test roll");
    if (msg) { $("wf-preview").append(renderMessage(msg)); playSound(a.sound); }
  };

  $("wf-form").onsubmit = async (e) => {
    e.preventDefault();
    const a = readForm();
    const err = validateAction(a);
    $("wf-error").textContent = err;
    if (err) return;
    const i = library.findIndex((o) => o.id === a.id);
    if (i >= 0) library[i] = a; else library.push(a);
    resetForm();
    await persist();
  };
  $("wf-cancel").onclick = resetForm;

  // Minimize / expand: the background page re-places this panel for us
  const mini = document.body.classList.contains("mini");
  const btn = $("minimize");
  if (mini) { btn.innerHTML = "&#9633;"; btn.title = "Open the World Formula panel"; }
  btn.onclick = () => announce("formula-toggle");
}

OBR.onReady(async () => {
  fillSelects();
  setup();
  resetForm();
  const meta = await OBR.room.getMetadata();
  library = Array.isArray(meta[LIB_KEY]) ? meta[LIB_KEY] : [];
  renderList();
  OBR.room.onMetadataChange((m) => {
    if (Array.isArray(m[LIB_KEY]) && JSON.stringify(m[LIB_KEY]) !== JSON.stringify(library)) {
      library = m[LIB_KEY];
      renderList();
    }
  });
});
