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
const GAP = 4;             // space between the bar and the strip
const MARGIN = 8;          // gap from the left edge of the screen
const TOP_OFFSET = 72;     // keeps everything BELOW Owlbear's top toolbar
const BOTTOM_OFFSET = 80;  // keeps room for Owlbear's menu button at the bottom left

// Set to true if your own frame image should replace Owlbear's default panel
// background (see theme.css). Leave false if you're not using a custom frame.
const HIDE_PAPER = false;

// These pages sit in the same folder as this file. "?t=" makes the page itself
// always load fresh. (The scripts inside them use ?v=7: bump it when you update files.)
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

export async function openMain() {
  await OBR.popover.open({
    ...common(await popoverSize()),
    id: BAR_ID,
    url: BAR_URL(),
    width: BAR_WIDTH,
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
