// Runs invisibly the whole time you're in an Owlbear room.
// Its only job now: open the combat bar (and the initiative strip) when you arrive.
// The sword icon and the bar's own button show/hide things directly (see bar.js).
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { showAll, hideAll, minimizeAll, restoreAll, listenForToggle, openToast } from "./bar.js?v=40";

OBR.onReady(async () => {
  try { await showAll(); } catch {}
  // Backup: the sword icon also asks us directly, so we close/open what we opened
  listenForToggle((cmd, data) => {
    if (cmd === "toast") openToast(data.text, data.ms).catch(() => {}); if (cmd === "hide") hideAll().catch(() => {}); if (cmd === "show") showAll().catch(() => {}); if (cmd === "minimize") minimizeAll().catch(() => {}); if (cmd === "restore") restoreAll().catch(() => {});
  });
});
