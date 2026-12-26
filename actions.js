// Small shared helpers: dice rolling, icons and the roll cards shown in the chat.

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

// ---------- Showing things on screen (shared by the bar) ----------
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
