// Opens and closes the combat sidebar on the left side of the screen.
// Shared by background.js (auto-open) and launcher.js (toolbar icon).
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";

export const BAR_ID = "com.example.combat/bar";

// ----- Size and position (change these to taste, in pixels) -----
const BAR_WIDTH = 400;     // how wide the sidebar is
const MARGIN = 8;          // gap from the left edge of the screen
const TOP_OFFSET = 72;     // keeps the sidebar BELOW Owlbear's top toolbar
const BOTTOM_OFFSET = 80;  // keeps room for Owlbear's menu button at the bottom left

// Set to true if your own frame image should replace Owlbear's default panel
// background (see theme.css). Leave false if you're not using a custom frame.
const HIDE_PAPER = false;

// The sidebar is index.html, which sits in the same folder as this file.
// The "?v=5" makes browsers fetch the newest copy. Bump it when you update files.
const BAR_URL = new URL("index.html?v=5", import.meta.url).href;

export async function openBar() {
  // Measure the screen so the sidebar fills the height.
  let height = 640;
  try {
    height = (await OBR.viewport.getHeight()) - TOP_OFFSET - BOTTOM_OFFSET;
  } catch {}
  height = Math.max(300, height);

  await OBR.popover.open({
    id: BAR_ID,
    url: BAR_URL,
    width: BAR_WIDTH,
    height,
    anchorReference: "POSITION",
    anchorPosition: { left: MARGIN, top: TOP_OFFSET },
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    marginThreshold: MARGIN,
    hidePaper: HIDE_PAPER,
    disableClickAway: true, // clicking the map doesn't close the sidebar
  });
}

export async function closeBar() {
  await OBR.popover.close(BAR_ID);
}
