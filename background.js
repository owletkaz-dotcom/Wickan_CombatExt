// Runs invisibly when you enter an Owlbear room, and opens the combat bar.
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { openBar } from "./bar.js";

OBR.onReady(() => {
  openBar();
});
