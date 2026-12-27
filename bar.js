// Shared settings and helpers for the combat sidebars on the left of the screen:
//   1. the main bar (index.html)
//   2. a narrow initiative strip right next to it (initiative.html)
// Only background.js opens and closes them. Everything else just sends it a request
// (see CMD_KEY below), because the background page is the one part that always works.
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";

export const BAR_ID = "com.example.combat/bar";
export const STRIP_ID = "com.example.combat/initiative-strip";

// Requests and answers travel through your own player data in Owlbear:
//   CMD_KEY   = what someone asked for  { action: "toggle-bar" | "toggle-strip", nonce }
//   STATE_KEY = what the background page reports back  { bar, strip, ack, error }
export const CMD_KEY = "com.example.combat/command";
export const STATE_KEY = "com.example.combat/state";

// ----- Size and position (change these to taste, in pixels) -----
const BAR_WIDTH = 400;     // how wide the main bar is
const STRIP_WIDTH = 72;    // how wide the initiative strip is
const MINI_WIDTH = 170;    // size of the minimized bar
const MINI_HEIGHT = 42;
const GAP = 4;             // space between the bar and the strip
const MARGIN = 8;          // gap from the left edge of the screen
const TOP_OFFSET = 72;     // keeps everything BELOW Owlbear's top toolbar
const BOTTOM_OFFSET = 80;  // keeps room for Owlbear's menu button at the bottom left

// Set to true if your own frame image should replace Owlbear's default panel
// background (see theme.css). Leave false if you're not using a custom frame.
const HIDE_PAPER = false;

// These pages sit in the same folder as this file. "?t=" makes the page itself
// always load fresh. (The scripts inside them use ?v=18: bump it when you update files.)
const stamp = () => Date.now();
const BAR_URL = () => new URL(`index.html?t=${stamp()}`, import.meta.url).href;
const STRIP_URL = () => new URL(`initiative.html?t=${stamp()}`, import.meta.url).href;

async function popoverSize() {
  let height = 640;
  try {
    height = (await OBR.viewport.getHeight()) - TOP_OFFSET - BOTTOM_OFFSET;
  } catch {}
  return Math.max(300, height);
}

function common(height) {
  return {
    height,
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    marginThreshold: MARGIN,
    hidePaper: HIDE_PAPER,
    disableClickAway: true, // clicking the map doesn't close them
  };
}

// mini = true opens a small title bar (the "minimized" bar) instead of the full one
export async function openMain(mini = false) {
  await OBR.popover.open({
    ...common(mini ? MINI_HEIGHT : await popoverSize()),
    id: BAR_ID,
    url: BAR_URL() + (mini ? "&mini=1" : ""),
    width: mini ? MINI_WIDTH : BAR_WIDTH,
    anchorPosition: { left: MARGIN, top: TOP_OFFSET },
  });
}

export async function openStrip() {
  await OBR.popover.open({
    ...common(await popoverSize()),
    id: STRIP_ID,
    url: STRIP_URL(),
    width: STRIP_WIDTH,
    anchorPosition: { left: MARGIN + BAR_WIDTH + GAP, top: TOP_OFFSET },
  });
}

export async function closeMain() {
  await OBR.popover.close(BAR_ID);
}

export async function closeStrip() {
  await OBR.popover.close(STRIP_ID);
}

// ----- Show / hide, shared by the sword icon, the background page and the bar -----
// Every page of this extension lives on the same website, so they can share a small
// note in the browser's own storage ("is the bar showing?", "do I want the strip?").
// That way each page can show/hide things directly, with no messages between pages.
const OPEN_FLAG = "com.example.combat/bar-open";
const STRIP_FLAG = "com.example.combat/strip-wanted";
const MINI_FLAG = "com.example.combat/combat-mini"; // is the bar minimized?

function readFlag(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "true";
  } catch { return fallback; }
}
function writeFlag(key, value) {
  try { localStorage.setItem(key, String(value)); } catch {}
}

export const isBarOpen = () => readFlag(OPEN_FLAG, false);
export const isStripWanted = () => readFlag(STRIP_FLAG, true);

export async function showAll() {
  await openMain();
  writeFlag(OPEN_FLAG, true);
  writeFlag(MINI_FLAG, false);
  if (isStripWanted()) await openStrip();
}

export async function hideAll() {
  await Promise.allSettled([closeMain(), closeStrip()]);
  writeFlag(OPEN_FLAG, false);
}

export async function toggleAll() {
  if (isBarOpen()) await hideAll();
  else await showAll();
}

export async function setStripWanted(on) {
  writeFlag(STRIP_FLAG, on);
  if (!isBarOpen()) return;
  if (on) await openStrip();
  else await closeStrip();
}

// ----- Backup line between this extension's pages -----
// Pages on the same website can talk to each other directly with a BroadcastChannel.
// The sword icon uses it to tell the background page and the bar to hide or show.
const CHANNEL = "com.example.combat/toggle";
export function announce(cmd, extra = {}) {
  try { const c = new BroadcastChannel(CHANNEL); c.postMessage({ cmd, ...extra }); setTimeout(() => c.close(), 500); } catch {}
}
export function listenForToggle(onCmd) {
  try {
    const c = new BroadcastChannel(CHANNEL);
    c.onmessage = (ev) => onCmd(ev.data && ev.data.cmd, ev.data);
  } catch {}
}

// ----- Minimize / restore (the "—" button in the bar) -----
// Minimize closes the initiative strip and shrinks the bar to a small title bar.
export async function minimizeAll() {
  await Promise.allSettled([closeStrip(), closeMain()]);
  await openMain(true);
  writeFlag(OPEN_FLAG, true);
  writeFlag(MINI_FLAG, true);
}

export async function restoreAll() {
  await Promise.allSettled([closeMain()]);
  await showAll();
}

// ----- Pop-up messages in the bottom-right corner of the Owlbear screen -----
// The bar asks the background page to show one (see showToast), because the bar itself
// is too small to hold it. Each one closes itself after "ms" milliseconds.
const TOAST_ID = "com.example.combat/toast";
const TOAST_WIDTH = 300;
const TOAST_HEIGHT = 64;
const TOAST_MARGIN = 24; // distance from the screen's right and bottom edges
let toastTimer = null;

export function showToast(text, ms = 1000) {
  announce("toast", { text: String(text), ms });
}

export async function openToast(text, ms) {
  let width = 1200, height = 800;
  try { width = await OBR.viewport.getWidth(); height = await OBR.viewport.getHeight(); } catch {}
  try { await OBR.popover.close(TOAST_ID); } catch {}
  const url = new URL(`toast.html?t=${stamp()}&ms=${ms}&text=${encodeURIComponent(text)}`, import.meta.url).href;
  await OBR.popover.open({
    id: TOAST_ID,
    url,
    width: TOAST_WIDTH,
    height: TOAST_HEIGHT,
    anchorReference: "POSITION",
    anchorPosition: { left: Math.max(0, width - TOAST_WIDTH - TOAST_MARGIN), top: Math.max(0, height - TOAST_HEIGHT - TOAST_MARGIN) },
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    marginThreshold: 0,
    hidePaper: true,
    disableClickAway: true,
  });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => OBR.popover.close(TOAST_ID).catch(() => {}), ms + 500);
}
