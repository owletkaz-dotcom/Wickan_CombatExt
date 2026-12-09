// Clicking the toolbar icon runs this: open the combat bar, then close this tiny popup.
// (The only Hide button is the one inside the bar itself.)
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { openBar } from "./bar.js?v=5";

OBR.onReady(async () => {
  try {
    await openBar();
  } catch (e) {
    document.getElementById("msg").textContent =
      "Couldn't open the bar: " + (e && e.message ? e.message : e);
    return; // leave this popup open so the message can be read
  }
  try {
    await OBR.action.close();
  } catch {}
});
