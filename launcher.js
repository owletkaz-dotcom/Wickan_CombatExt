// Clicking the toolbar (sword) icon runs this: show the bar if it's hidden, hide it if
// it's showing, then close this tiny popup.
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { toggleAll, isBarOpen, announce } from "./bar.js?v=11";

window.__stage = "launcher.js started but Owlbear never said ready";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (text) => {
  document.getElementById("status").textContent = "";
  document.getElementById("msg").textContent = text;
};

OBR.onReady(async () => {
  window.__stage = "Owlbear ready";
  document.getElementById("status").textContent = isBarOpen() ? "Hiding…" : "Showing…";
  const willHide = isBarOpen();
  announce(willHide ? "hide" : "show");
  try {
    await toggleAll();
  } catch (e) {
    say("Owlbear said: " + (e && e.message ? e.message : e));
    return; // leave this popup open so the message can be read
  }
  // Close this popup (a few tries, in case the first is too early)
  let closed = false;
  for (const wait of [0, 250, 800]) {
    await sleep(wait);
    try { await OBR.action.close(); closed = true; } catch (e) { say("Couldn't close: " + (e && e.message ? e.message : e)); }
  }
  if (!closed) return;
});
