// Clicking the toolbar (sword) icon runs this: show the bar if it's hidden,
// hide it if it's showing, then close this tiny popup.
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { openBar, closeBar, isBarOpen } from "./bar.js?v=6";

const say = (text) => { document.getElementById("msg").textContent = text; };

OBR.onReady(async () => {
  try {
    if (await isBarOpen()) {
      await closeBar();
      // Double-check it really went away, so a failure isn't silent
      await new Promise((r) => setTimeout(r, 250));
      if (await isBarOpen()) {
        say("Owlbear didn't close the bar. Tell Claude this message.");
        return; // leave this popup open so the message can be read
      }
    } else {
      await openBar();
    }
  } catch (e) {
    say("Couldn't do that: " + (e && e.message ? e.message : e));
    return;
  }
  try {
    await OBR.action.close();
  } catch {}
});
