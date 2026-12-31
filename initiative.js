// The narrow initiative strip: shows everyone in the initiative as a token
// portrait, in turn order, with the current turn highlighted.
// It reads the same shared initiative list that the main bar writes.
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { normalize } from "./turns.js?v=41";

const NS = "com.example.combat";
const INIT_KEY = `${NS}/initiative`;

let initiative = normalize(null); // { round, activeId, list: [{ id, name, value, tokenId?, done }] }
let tokens = {};        // tokenId -> { image } (looked up live from the map)
let lastSignature = ""; // used to avoid redrawing when nothing visible changed
let known = null;       // id -> value as last drawn (null until the first draw): used to flash + roll new or changed entries

const $ = (id) => document.getElementById(id);

// Look up the current picture of each token from the map
async function loadTokens() {
  const ids = initiative.list.map((e) => e.tokenId).filter(Boolean);
  const found = {};
  if (ids.length) {
    try {
      if (await OBR.scene.isReady()) {
        const items = await OBR.scene.items.getItems(ids);
        items.forEach((item) => {
          if (item.type === "IMAGE") {
            found[item.id] = { image: item.image && item.image.url };
          }
        });
      }
    } catch {}
  }
  tokens = found;
}

function signature() {
  return JSON.stringify([initiative, Object.entries(tokens)]);
}

function makePortrait(entry) {
  const portrait = document.createElement("div");
  portrait.className = "portrait";

  const letter = () => {
    portrait.textContent = (entry.name || "?").trim().charAt(0).toUpperCase() || "?";
  };

  const token = entry.tokenId && tokens[entry.tokenId];
  if (token && token.image) {
    const img = document.createElement("img");
    img.alt = "";
    img.src = token.image;
    img.onerror = () => { img.remove(); letter(); }; // picture failed: show a letter
    portrait.append(img);
  } else {
    letter();
  }
  return portrait;
}

async function removeEntry(id) {
  // Read the latest list first so we never overwrite someone else's change
  const meta = await OBR.room.getMetadata();
  if (!meta[INIT_KEY]) return;
  const data = normalize(meta[INIT_KEY]);
  const index = data.list.findIndex((e) => e.id === id);
  if (index < 0) return;
  data.list.splice(index, 1);
  if (data.activeId === id) data.activeId = null; // the active token left: press Start round again
  await OBR.room.setMetadata({ [INIT_KEY]: data });
}

// The initiative number rapidly rises from 0 to its value (like a card being played)
function roll(el, target, delay = 0, ms = 700) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.textContent = "0";
  setTimeout(() => {
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / ms);
      el.textContent = t < 1 ? Math.round(target * (1 - Math.pow(1 - t, 3))) : target;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, delay);
}

function render() {
  lastSignature = signature();
  $("round").textContent = `R${initiative.round}`;

  const ul = $("list");
  ul.innerHTML = "";

  if (initiative.list.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.innerHTML = "No one<br>yet";
    ul.append(empty);
    known = {};
    return;
  }

  let fresh = 0; // how many entries are flashing, so they start one after another
  initiative.list.forEach((entry, i) => {
    const li = document.createElement("li");
    li.className = "entry" + (entry.id === initiative.activeId ? " active" : "") + (entry.done ? " done" : "");
    li.title = `${entry.name} (${entry.value})` + (entry.ownerName ? ` - ${entry.ownerName}` : "") + (entry.done ? " - already played this round" : "");

    const num = document.createElement("span");
    num.className = "num";
    num.textContent = entry.value;

    const label = document.createElement("span");
    label.className = "label";
    label.textContent = entry.name;

    const x = document.createElement("button");
    x.className = "x";
    x.textContent = "✕";
    x.title = "Remove from initiative";
    x.onclick = (e) => {
      e.stopPropagation();
      removeEntry(entry.id);
    };

    // Clicking a portrait selects that token on the map
    li.onclick = () => {
      if (entry.tokenId) OBR.player.select([entry.tokenId]).catch(() => {});
    };

    li.append(makePortrait(entry), num, label, x);
    ul.append(li);

    // newly added (or re-numbered) tokens flash silver and their number rolls up
    if (known && known[entry.id] !== entry.value) {
      const delay = fresh * 120;
      fresh += 1;
      li.classList.add("flash");
      li.style.setProperty("--flash-delay", `${delay}ms`);
      roll(num, entry.value, delay);
    }
  });
  known = Object.fromEntries(initiative.list.map((e) => [e.id, e.value]));

  const active = ul.querySelector(".entry.active");
  if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
}

async function refresh() {
  await loadTokens();
  render();
}

OBR.onReady(async () => {
  const meta = await OBR.room.getMetadata();
  if (meta[INIT_KEY]) initiative = normalize(meta[INIT_KEY]);
  await refresh();

  OBR.room.onMetadataChange(async (m) => {
    if (m[INIT_KEY]) {
      initiative = normalize(m[INIT_KEY]);
      await refresh();
    }
  });

  // Token pictures can change on the map; redraw only if something we show changed
  try {
    OBR.scene.items.onChange(async () => {
      await loadTokens();
      if (signature() !== lastSignature) render();
    });
    OBR.scene.onReadyChange(refresh);
  } catch {}
});
