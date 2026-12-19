import assert from "node:assert/strict";
import test from "node:test";
import { restoresStoredPlace } from "../src/lib/place/selection";
import { shouldPlayFilm } from "../src/lib/site/film";

test("a saved place is not written back onto the landing page", () => { assert.equal(restoresStoredPlace("/"), false); assert.equal(restoresStoredPlace("/ballot"), true); assert.equal(restoresStoredPlace("/races/2026-house-KY-03"), true); });

test("the film stays paused off screen when the tab returns", () => { assert.equal(shouldPlayFilm({ tabHidden: false, heroOnScreen: true }), true); assert.equal(shouldPlayFilm({ tabHidden: false, heroOnScreen: false }), false); assert.equal(shouldPlayFilm({ tabHidden: true, heroOnScreen: true }), false); });
