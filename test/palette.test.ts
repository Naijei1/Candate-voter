import assert from "node:assert/strict";
import test from "node:test";
import { palette } from "./helpers/styles";

function luminance(hex: string): number { const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

const dark = palette("dark");
const light = palette("light");

function token(colors: Map<string, string>, name: string) {
  const value = colors.get(name);
  assert.ok(value, name);
  return value;
}

function ratio(one: string, two: string): number { const a = luminance(one) + 0.05; const b = luminance(two) + 0.05; return Math.max(a, b) / Math.min(a, b); }

test("accent, text and status tokens are AA on their surfaces and party is never the interface colour", () => {
  assert.equal(token(dark, "accent").toLowerCase(), "#3c5aa6");
  assert.equal(token(dark, "link").toLowerCase(), "#8fb2ff");
  assert.equal(token(dark, "surface").toLowerCase(), "#1d232a");
  assert.equal(token(dark, "band").toLowerCase(), "#191e24");
  assert.equal(token(dark, "cream").toLowerCase(), "#f6f1e7");
  assert.ok(ratio(token(dark, "cream"), token(dark, "bg")) >= 7, "cream on bg");
  assert.ok(ratio(token(dark, "map-ky"), token(dark, "map-1")) >= 3, "Kentucky stands out on the map");
  assert.equal(token(dark, "err").toLowerCase(), "#ff8f85");
  const hsl = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return { s: mx === mn ? 0 : (mx - mn) / mx }; };
  assert.ok(hsl(token(dark, "accent")).s - hsl(token(dark, "party-d")).s >= 0.2, "brand blue vs D stripe saturation");
  assert.equal(token(dark, "bg").toLowerCase(), "#14171a");
  for (const [theme, name] of [[dark, "dark"], [light, "light"]] as const) {
    const surface = token(theme, "surface");
    for (const key of ["text", "text-muted", "link", "ok", "warn", "err", "chip-text"]) { const against = key === "chip-text" ? token(theme, "chip-bg") : surface; assert.ok(ratio(token(theme, key), against) >= 4.5, `${name} ${key} on ${against}: ${ratio(token(theme, key), against)}`); }
    assert.ok(ratio(token(theme, "accent"), token(theme, "on-accent")) >= 4.5, `${name} on-accent`);
    assert.ok(ratio(token(theme, "border-strong"), surface) >= 3, `${name} border-strong`);
    assert.ok(ratio(token(theme, "accent-t"), token(theme, "bg")) >= 4.5, `${name} accent text on bg`);
  }
  for (const key of ["party-r", "party-d", "party-i"]) assert.ok(ratio(token(dark, key), token(dark, "surface")) >= 3, key);
});

test("dark text, party chips and chart series retain contrast on their own surfaces", () => {
  const pairs = [ ["text-muted", "surface", 4.5], ["text-subtle", "surface", 4.5], ["text-muted", "bg", 4.5], ["accent-t", "surface", 4.5], ["chip-text", "chip-bg", 4.5], ["link", "surface", 4.5], ["map-on", "map-1", 3], ["map-on", "map-0", 3], ["map-on", "map-hover", 3], ["focus", "bg", 3], ["ramp-2", "surface", 3] ] as const;
  for (const [first, second, minimum] of pairs) { const value = ratio(token(dark, first), token(dark, second)); assert.ok(value >= minimum, `${first} on ${second}: ${value}`); }
});
