// Runs invisibly the whole time you're in an Owlbear room. It:
//   - opens the combat bar (and the initiative strip) when you arrive
//   - shows/hides them when asked (sword icon, or the sidebar button in the bar)
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { openMain, openStrip, closeMain, closeStrip, CMD_KEY, STATE_KEY } from "./bar.js?v=7";

const STRIP_PREF_KEY = "com.example.combat/strip-wanted";

let barOpen = false;
let stripWanted = loadStripWanted(); // remembered, so a hidden strip stays hidden
let lastNonce = null;
const handled = new Set();           // requests already dealt with (never run one twice)
let queue = Promise.resolve();       // handles one request at a time

function loadStripWanted() {
  try {
    const saved = localStorage.getItem(STRIP_PREF_KEY);
    return saved === null ? true : saved === "true";
  } catch {
    return true;
  }
}

function saveStripWanted() {
  try { localStorage.setItem(STRIP_PREF_KEY, String(stripWanted)); } catch {}
}

// Tell everyone listening (the bar's button, the sword icon) what's going on
async function publish(ack, error) {
  await OBR.player.setMetadata({
    [STATE_KEY]: {
      bar: barOpen,
      strip: barOpen && stripWanted,
      ack: ack || null,
      error: error || null,
    },
  });
}

async function showBar() {
  await openMain();
  barOpen = true;
  if (stripWanted) await openStrip();
}

async function hideBar() {
  await Promise.allSettled([closeMain(), closeStrip()]);
  barOpen = false;
}

async function setStrip(on) {
  stripWanted = on;
  saveStripWanted();
  if (!barOpen) return;
  if (on) await openStrip();
  else await closeStrip();
}

async function handle(cmd) {
  let error = null;
  try {
    if (cmd.action === "toggle-bar") {
      if (barOpen) await hideBar();
      else await showBar();
    } else if (cmd.action === "toggle-strip") {
      await setStrip(!stripWanted);
    }
  } catch (e) {
    error = e && e.message ? e.message : String(e);
  }
  await publish(cmd.nonce, error);
}

OBR.onReady(async () => {
  // Ignore any request left over from before this page loaded
  const mine = await OBR.player.getMetadata();
  lastNonce = mine[CMD_KEY] && mine[CMD_KEY].nonce;

  try {
    await showBar();
  } catch {}
  await publish(null, null);

  OBR.player.onChange((player) => {
    const cmd = player.metadata && player.metadata[CMD_KEY];
    if (!cmd || cmd.nonce === lastNonce || handled.has(cmd.nonce)) return;
    lastNonce = cmd.nonce;
    handled.add(cmd.nonce);
    queue = queue.then(() => handle(cmd));
  });
});
