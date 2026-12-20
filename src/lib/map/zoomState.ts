import { normalizeRegionId } from "../region";
import { knownCode } from "./urlState";

export type ZoomState =
  | { phase: "us" }
  | { phase: "zoomingIn" | "state"; code: string; district: string | null }
  | { phase: "zoomingOut"; code: string };
export type Action =
  | { type: "ZOOM"; code: string; district?: string | null; reduced?: boolean }
  | { type: "BACK"; reduced?: boolean }
  | { type: "ARRIVED" | "DONE_OUT" }
  | { type: "PICK_DISTRICT"; id: string };

export function zoomReducer(state: ZoomState, action: Action): ZoomState {
  switch (action.type) {
    case "ZOOM":
      if (!knownCode(action.code)) return state;
      return {
        phase: action.reduced ? "state" : "zoomingIn",
        code: action.code,
        district: normalizeRegionId("district", action.district, action.code),
      };
    case "ARRIVED":
      return state.phase === "zoomingIn" ? { ...state, phase: "state" } : state;
    case "BACK":
      if (state.phase === "us" || state.phase === "zoomingOut") return state;
      return action.reduced ? { phase: "us" } : { phase: "zoomingOut", code: state.code };
    case "DONE_OUT":
      return state.phase === "zoomingOut" ? { phase: "us" } : state;
    case "PICK_DISTRICT":
      if (state.phase !== "state") return state;
      const district = normalizeRegionId("district", action.id, state.code);
      return district ? { ...state, district } : state;
  }
}
