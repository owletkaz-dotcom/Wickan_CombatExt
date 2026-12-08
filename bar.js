// Opens and closes the full-width combat bar along the bottom of the screen.
// Shared by background.js (auto-open) and launcher.js (toolbar icon buttons).
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";

export const BAR_ID = "com.example.combat/bar";

// How tall the bar is, in pixels. Make it bigger or smaller to taste.
export const BAR_HEIGHT = 320;

// The bar is index.html, which sits in the same folder as this file.
const BAR_URL = new URL("index.html", import.meta.url).href;

export async function openBar() {
  // Measure the screen so the bar can span the whole width and sit at the bottom.
  let width = window.screen.width;
  let height = window.screen.height;
  try {
    width = await OBR.viewport.getWidth();
    height = await OBR.viewport.getHeight();
  } catch {}

  await OBR.popover.open({
    id: BAR_ID,
    url: BAR_URL,
    width,
    height: BAR_HEIGHT,
    anchorReference: "POSITION",
    anchorPosition: { left: 0, top: height - BAR_HEIGHT },
    anchorOrigin: { horizontal: "LEFT", vertical: "TOP" },
    transformOrigin: { horizontal: "LEFT", vertical: "TOP" },
    marginThreshold: 0,   // no gap around the edges
    hidePaper: true,      // our own page draws the background
    disableClickAway: true, // clicking the map doesn't close the bar
  });
}

export async function closeBar() {
  await OBR.popover.close(BAR_ID);
}
