// Opens and closes the combat sidebars on the left side of the screen:
//   1. the main bar (index.html)
//   2. a narrow initiative strip right next to it (initiative.html)
// Shared by background.js (auto-open) and launcher.js (toolbar icon).
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";

export const BAR_ID = "com.example.combat/bar";
export const STRIP_ID = "com.example.combat/initiative-strip";

// Used to ask "is the bar open right now?" (the bar answers if it is)
export const PING = "com.example.combat/ping";
export const PONG = "com.example.combat/pong";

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

// These pages sit in the same folder as this file.
// The "?v=6" makes browsers fetch the newest copy. Bump it when you update files.
const BAR_URL = new URL("index.html?v=6", import.meta.url).href;
const STRIP_URL = new URL("initiative.html?v=6", import.meta.url).href;

export async function openBar() {
  // Measure the screen so both bars fill the height.
  let height = 640;
  try {
    height = (await OBR.viewport.getHeight()) - TOP_OFFSET - BOTTOM_OFFSET;
  } catch {}
  height = Math.max(300, height);

  const common = {
    height,
    anchorReference: "POSITION",
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    marginThreshold: MARGIN,
    hidePaper: HIDE_PAPER,
    disableClickAway: true, // clicking the map doesn't close them
  };

  await OBR.popover.open({
    ...common,
    id: BAR_ID,
    url: BAR_URL,
    width: BAR_WIDTH,
    anchorPosition: { left: MARGIN, top: TOP_OFFSET },
  });

  await OBR.popover.open({
    ...common,
    id: STRIP_ID,
    url: STRIP_URL,
    width: STRIP_WIDTH,
    anchorPosition: { left: MARGIN + BAR_WIDTH + GAP, top: TOP_OFFSET },
  });
}

export async function closeBar() {
  const results = await Promise.allSettled([
    OBR.popover.close(BAR_ID),
    OBR.popover.close(STRIP_ID),
  ]);
  const failed = results.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
}

// Asks the bar page "are you there?" and waits a moment for an answer.
export function isBarOpen(waitMs = 400) {
  return new Promise((resolve) => {
    let finished = false;
    let stopListening = () => {};
    const finish = (answer) => {
      if (finished) return;
      finished = true;
      try { stopListening(); } catch {}
      resolve(answer);
    };
    stopListening = OBR.broadcast.onMessage(PONG, () => finish(true)) || stopListening;
    OBR.broadcast
      .sendMessage(PING, "ping", { destination: "LOCAL" })
      .catch(() => finish(false));
    setTimeout(() => finish(false), waitMs);
  });
}
