import test from "node:test";
import { equal } from "node:assert/strict";
import { readStateParam, writeStateParam } from "../src/lib/map/urlState";
test("known states replace only map parameters", (t) => {
  equal(readStateParam("?state=tx"), "TX");
  for (const invalid of ["ZZ", "DC", "XX1", ""]) equal(readStateParam("?state=" + invalid), null);
  const href = "https://example.org/states?q=a#map";
  const location = { href };
  const history = {
    replaceState(_: unknown, title: string, url: URL) {
      location.href = url.href;
    },
  };
  Object.assign(globalThis, { location, history });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "location");
    Reflect.deleteProperty(globalThis, "history");
  });
  writeStateParam("KY");
  equal(location.href, "https://example.org/states?q=a&state=KY#map");
  writeStateParam(null);
  equal(location.href, href);
});
