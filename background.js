// Runs invisibly when you enter an Owlbear room, and opens the combat sidebar.
import OBR from "https://esm.sh/@owlbear-rodeo/sdk@3";
import { openBar } from "./bar.js?v=5";

OBR.onReady(() => {
  openBar();
});
