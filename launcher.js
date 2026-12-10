// Clicking the toolbar (sword) icon runs this: ask the background page to show the bar
// if it's hidden, or hide it if it's showing, then close this tiny popup.
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { CMD_KEY, STATE_KEY } from "./bar.js?v=7";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (text) => {
  document.getElementById("status").textContent = "";
  document.getElementById("msg").textContent = text;
};

OBR.onReady(async () => {
  const nonce = `${Date.now()}-${Math.random()}`;
  let reply = null;

  const stopListening = OBR.player.onChange((player) => {
    const state = player.metadata && player.metadata[STATE_KEY];
    if (state && state.ack === nonce) reply = state;
  });

  try {
    await OBR.player.setMetadata({ [CMD_KEY]: { action: "toggle-bar", nonce } });
  } catch (e) {
    say("Couldn't send the request: " + (e && e.message ? e.message : e));
    return;
  }

  // Wait up to 3 seconds for the background page to answer
  for (let i = 0; i < 30 && !reply; i++) await sleep(100);
  try { stopListening && stopListening(); } catch {}

  if (!reply) {
    say("The background page didn't answer. Refresh the room (F5), then click the icon again.");
    return; // leave this popup open so the message can be read
  }
  if (reply.error) {
    say("Owlbear said: " + reply.error);
    return;
  }

  // All done: close this popup (a few tries, in case the first is too early)
  for (const wait of [0, 250, 800]) {
    await sleep(wait);
    try { await OBR.action.close(); } catch {}
  }
});
