// Runs invisibly the whole time you're in an Owlbear room.
// Its only job now: open the combat bar (and the initiative strip) when you arrive.
// The sword icon and the bar's own button show/hide things directly (see bar.js).
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { showAll } from "./bar.js?v=8";

OBR.onReady(async () => {
  try { await showAll(); } catch {}
});
