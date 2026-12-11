// Shared "brains" for actions: dice, the four action types, and sounds.
// Used by the Combat bar (to roll) and the World Formula panel (to build and test).

export const LIB_KEY = "com.example.combat/library"; // the GM's action library (room data)

// ---------- The kinds of action the GM can make ----------
export const TYPES = [
  { id: "dice", label: "Dice roll", hint: "Rolls one dice formula and shows the number." },
  { id: "attack", label: "Attack + damage", hint: "Rolls an attack AND a damage dice in the same message." },
  { id: "table", label: "Roll table (text / images)", hint: "Rolls a dice, then shows the text or image/GIF listed for that result instead of a number." },
  { id: "conditional", label: "Dice with conditions", hint: "Rolls a dice, shows the number, and adds the text for the first condition that matches." },
];
export const typeLabel = (id) => (TYPES.find((t) => t.id === id) || TYPES[0]).label;

// ---------- Sounds ----------
// "builtin:..." sounds are made by the browser (no files needed).
// Anything else is a link (https://...) or a file in the repo's sounds folder (sounds/gun.mp3).
export const BUILTIN_SOUNDS = [
  ["builtin:gunshot", "Gunshot"],
  ["builtin:explosion", "Explosion"],
  ["builtin:sword", "Sword swing"],
  ["builtin:magic", "Magic"],
  ["builtin:coin", "Coin / pickup"],
  ["builtin:click", "Click"],
];

let audioCtx = null;
function ctx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function noise(c, seconds) {
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * seconds)), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

function envelope(c, node, peak, seconds) {
  const g = c.createGain();
  g.gain.setValueAtTime(peak, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + seconds);
  node.connect(g).connect(c.destination);
  return g;
}

function tone(c, type, from, to, seconds, peak) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(to, c.currentTime + seconds);
  envelope(c, o, peak, seconds);
  o.start();
  o.stop(c.currentTime + seconds);
}

function filtered(c, src, type, freq) {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  src.connect(f);
  return f;
}

const SYNTH = {
  gunshot(c) {
    const n = noise(c, 0.35);
    envelope(c, filtered(c, n, "lowpass", 5000), 1, 0.3);
    n.start();
    tone(c, "sine", 160, 40, 0.25, 0.9); // the "thump"
  },
  explosion(c) {
    const n = noise(c, 1.4);
    envelope(c, filtered(c, n, "lowpass", 700), 1, 1.3);
    n.start();
    tone(c, "sine", 90, 25, 1.0, 0.9);
  },
  sword(c) {
    const n = noise(c, 0.3);
    const f = filtered(c, n, "bandpass", 800);
    f.frequency.setValueAtTime(800, c.currentTime);
    f.frequency.exponentialRampToValueAtTime(5000, c.currentTime + 0.25);
    envelope(c, f, 0.8, 0.28);
    n.start();
  },
  magic(c) {
    tone(c, "sine", 500, 1500, 0.6, 0.3);
    tone(c, "triangle", 750, 2200, 0.6, 0.15);
  },
  coin(c) {
    tone(c, "square", 988, 988, 0.08, 0.15);
    setTimeout(() => tone(c, "square", 1319, 1319, 0.35, 0.15), 80);
  },
  click(c) {
    tone(c, "square", 1200, 600, 0.05, 0.2);
  },
};

const SOUND_FILE_RE = /\.(mp3|wav|ogg|m4a|aac|webm)(\?.*)?$/i;

// Plays a sound. Never throws: a missing or blocked sound just stays silent.
export function playSound(spec) {
  const s = String(spec || "").trim();
  if (!s) return;
  try {
    if (s.startsWith("builtin:")) {
      const make = SYNTH[s.slice(8)];
      if (make) make(ctx());
      return;
    }
    const ok = SOUND_FILE_RE.test(s) && (s.startsWith("https://") || (!s.includes(":") && !s.startsWith("//")));
    if (!ok) return;
    const a = new Audio(s);
    a.volume = 0.8;
    a.play().catch(() => {});
  } catch {}
}

// ---------- Dice ----------
// Understands things like: d20, 2d6, 1d20+5, 3d8-2
export function rollDice(formula) {
  const m = String(formula).replace(/\s/g, "").match(/^(\d*)d(\d+)([+-]\d+)?$/i);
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

// An image can be a file in the repo (goblin.png) or an https:// link.
const IMAGE_RE = /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i;
export function isImageRef(text) {
  const t = String(text || "").trim();
  return IMAGE_RE.test(t) && (t.startsWith("https://") || (!t.includes(":") && !t.startsWith("//")));
}

// ---------- Rules (for roll tables and conditions) ----------
// One rule per line:   key: what to show
//   keys:  5   2-4   >=20   <=1   >10   <3   else
// Everything after the FIRST colon is the content (so https:// links are fine).
export function parseRules(text) {
  const rules = [];
  const errors = [];
  String(text || "").split("\n").forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const cut = line.indexOf(":");
    if (cut < 1) { errors.push(`Line ${i + 1}: use  key: text   (for example  1-2: Goblins)`); return; }
    const key = line.slice(0, cut).trim().toLowerCase();
    const content = line.slice(cut + 1).trim();
    if (!content) { errors.push(`Line ${i + 1}: nothing after the colon`); return; }
    let test = null;
    let m;
    if (key === "else" || key === "otherwise" || key === "*") test = () => true;
    else if ((m = key.match(/^(>=|<=|>|<)\s*(-?\d+)$/))) {
      const n = Number(m[2]);
      test = { ">=": (v) => v >= n, "<=": (v) => v <= n, ">": (v) => v > n, "<": (v) => v < n }[m[1]];
    } else if ((m = key.match(/^(-?\d+)\s*-\s*(-?\d+)$/))) {
      const lo = Math.min(Number(m[1]), Number(m[2]));
      const hi = Math.max(Number(m[1]), Number(m[2]));
      test = (v) => v >= lo && v <= hi;
    } else if ((m = key.match(/^(-?\d+)$/))) {
      const n = Number(m[1]);
      test = (v) => v === n;
    }
    if (!test) { errors.push(`Line ${i + 1}: "${line.slice(0, cut)}" isn't a number, range (2-4), condition (>=20) or "else"`); return; }
    rules.push({ key, content, test });
  });
  return { rules, errors };
}

// Returns an error message, or "" if the action is fine.
export function validateAction(a) {
  if (!a.name || !a.name.trim()) return "Give the action a name.";
  if (!a.icon || !a.icon.trim()) return "Give the action an icon (an emoji, or an image file/link).";
  if (!rollDice(a.formula)) return "Dice format should look like 1d20+5, 2d6, or d8-1";
  if (a.type === "attack" && !rollDice(a.damage)) return "The damage dice should look like 2d6+3";
  if (a.type === "table" || a.type === "conditional") {
    const { rules, errors } = parseRules(a.rules);
    if (errors.length) return errors[0];
    if (rules.length === 0) return "Add at least one rule line, like   1-3: Something happens";
  }
  return "";
}

// ---------- Rolling an action ----------
const sign = (n) => (n > 0 ? "+" : "-");

function detailText(formula, r, bonus, statLabel) {
  let text = `${formula}: [${r.rolls.join(", ")}]`;
  if (r.mod) text += ` ${sign(r.mod)} ${Math.abs(r.mod)}`;
  if (bonus) text += ` + ${statLabel} ${bonus}`;
  return text;
}

function contentPart(content) {
  return isImageRef(content) ? { image: content.trim() } : { text: content };
}

// Rolls a library action and returns the chat message everyone will see.
export function buildMessage(a, stats, who) {
  const bonus = a.stat ? stats[a.stat] || 0 : 0;
  const msg = { who, icon: a.icon, label: a.name, gif: a.gif || "", sound: a.sound || "", parts: [] };

  const main = rollDice(a.formula);
  if (!main) return null;
  const mainTotal = main.total + bonus;

  if (a.type === "attack") {
    const dmg = rollDice(a.damage);
    if (!dmg) return null;
    msg.parts.push({ title: "Attack", total: mainTotal, detail: detailText(a.formula, main, bonus, a.stat) });
    msg.parts.push({ title: "Damage", total: dmg.total, detail: detailText(a.damage, dmg, 0, "") });
  } else if (a.type === "table") {
    const { rules } = parseRules(a.rules);
    const hit = rules.find((r) => r.test(mainTotal));
    msg.parts.push({
      detail: `Rolled ${mainTotal}  (${detailText(a.formula, main, bonus, a.stat)})`,
      ...(hit ? contentPart(hit.content) : { text: `No entry for ${mainTotal}` }),
    });
  } else if (a.type === "conditional") {
    const { rules } = parseRules(a.rules);
    const hit = rules.find((r) => r.test(mainTotal));
    msg.parts.push({
      total: mainTotal,
      detail: detailText(a.formula, main, bonus, a.stat),
      ...(hit ? contentPart(hit.content) : {}),
    });
  } else {
    msg.parts.push({ total: mainTotal, detail: detailText(a.formula, main, bonus, a.stat) });
  }
  return msg;
}

// ---------- Showing things on screen (shared by the bar and the World Formula panel) ----------
// An icon can be an emoji (⚔️) OR an image: a file in your repo (sword.png)
// or an https:// link. Anything else is shown as plain text.
export function makeIcon(icon) {
  const text = String(icon || "").trim();
  if (!isImageRef(text)) return document.createTextNode(text);
  const img = document.createElement("img");
  img.className = "icon-img";
  img.alt = "";
  img.src = text; // file names load from the same folder as the page
  return img;
}

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

// Builds one chat message card. Handles old-style rolls and the new "parts" style.
export function renderMessage(msg) {
  const div = el("div", "msg");
  const what = el("div", "what");
  what.append(makeIcon(msg.icon), ` ${msg.label}`);
  div.append(el("div", "who", msg.who), what);

  if (Array.isArray(msg.parts)) {
    msg.parts.forEach((p) => {
      const part = el("div", "part");
      if (p.title) part.append(el("div", "part-title", p.title));
      if (p.total !== undefined) part.append(el("div", "total", p.total));
      if (p.text) part.append(el("div", "result-text", p.text));
      if (p.image && isImageRef(p.image)) {
        const img = document.createElement("img");
        img.src = p.image;
        part.append(img);
      }
      if (p.detail) part.append(el("div", "detail", p.detail));
      div.append(part);
    });
  } else {
    div.append(el("div", "total", msg.total));
    let text = `${msg.formula}: [${msg.rolls.join(", ")}]`;
    if (msg.mod) text += ` ${msg.mod > 0 ? "+" : "-"} ${Math.abs(msg.mod)}`;
    if (msg.statBonus) text += ` + ${msg.statLabel} ${msg.statBonus}`;
    div.append(el("div", "detail", text));
  }

  // Only allow https image links
  if (msg.gif && msg.gif.startsWith("https://")) {
    const img = document.createElement("img");
    img.src = msg.gif;
    div.append(img);
  }
  return div;
}
