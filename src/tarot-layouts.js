import { TAROT_SPREAD_POSITIONS } from "./tarot-calculator.js";
const layouts = {
  "one-oracle": [[50,50]], "three-time": [[25,50],[50,50],[75,50]],
  "choice-five": [[50,50],[30,32],[30,68],[70,32],[70,68]],
  "relationship-six": [[25,36],[75,36],[50,50],[50,24],[25,70],[75,70]],
  "horseshoe-seven": [[18,70],[28,48],[42,32],[58,32],[72,48],[82,70],[50,72]],
  "celtic-cross": [[38,50],[38,50,90],[38,24],[38,76],[18,50],[58,50],[80,78],[80,58],[80,38],[80,18]],
  "three-months": [[25,50],[50,50],[75,50]], "problem-solving-three": [[25,50],[50,50],[75,50]],
};
export const TAROT_LAYOUT_VERSION = "ns.tarot.legacy-eight-layouts.v1";
export const TAROT_LAYOUTS = Object.fromEntries(Object.entries(layouts).map(([spread, rows]) => [spread, rows.map(([x,y,rotationDegrees=0], i) => ({ positionId: TAROT_SPREAD_POSITIONS[spread][i], x:x/100, y:y/100, rotationDegrees }))]));
