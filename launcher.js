// The small menu behind the toolbar icon: show or hide the combat bar.
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { openBar, closeBar } from "./bar.js";

OBR.onReady(() => {
  document.getElementById("show").onclick = () => openBar();
  document.getElementById("hide").onclick = () => closeBar();
});
