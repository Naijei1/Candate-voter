import { cache } from "react";
import { personView, raceView } from "./people";

export const loadRace = cache(raceView);
export const loadPerson = cache(personView);
