"use client";
import type { FollowType, Target, ZipLookupPayload } from "./client-core";
import { ordinal, followTarget, deviceKey, loadFollows, matches, withBasePath, writeFollow, shouldPlayFilm, isGoatCounterHostname, normalizeBasePath, normalizeGoatCounterPath, sendCityPageview, HOUSE_SEATS, stateName, normalizeZip, settleZipLookup, zipLookupErrorCopy } from "./client-core";
import { startTransition, useCallback, type RefObject, createContext, useEffect, useRef, useState, type FormEvent, useId, useLayoutEffect, useMemo } from "react";
import type { FeedItem, FeedLean, FeedLevel, ZipRace } from "./view";
import { normalizeRegionId, districtLabel, type RegionKind, type GeoRegion } from "./region";
import { districtMapFor, findRacesByZip } from "./actions"; import { usePathname } from "next/navigation";
export function readJson<T>(key: string, fallback: T): T { try { const raw = localStorage.getItem(key); if (raw == null) return fallback; const value = JSON.parse(raw) as T; return value == null ? fallback : value; } catch { return fallback; } }
function writeJson(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { } } export type Place = { c: string; d: number[]; t: number }; const PLACE_TTL = 90 * 864e5; export const PLACE_EVENT = "tv:place";
export function readPlace(): Place | null { const place = readJson<Place | null>("tv-place", null); if (!place || !place.c || !Array.isArray(place.d) || Date.now() - place.t >= PLACE_TTL) return null; return place; }
export function savePlace(county: string, districts: number[]) { writeJson("tv-place", { c: county, d: districts, t: Date.now() }); window.dispatchEvent(new Event(PLACE_EVENT)); }
export function placeName(place: Place): string { const label = place.d.length > 1 ? `Districts ${place.d.join(" and ")}` : `District ${place.d[0]}`; return `${place.c} County, ${label}`; }
export function placeHref(place: Place | null): string { return place ? `/ballot?county=${encodeURIComponent(place.c)}` : "/ballot"; } export const SAVED_EVENT = "tv:saved";
export function savedKeys(): string[] { const keys = readJson<unknown>("tv-saved", []); return Array.isArray(keys) ? keys.filter((key): key is string => typeof key === "string") : []; }
export function savedNames(): Record<string, string> { return readJson<Record<string, string>>("tv-saved-names", {}); }
export function savedTargets() { const types = readJson<Record<string, FollowType>>("tv-saved-types", {}); return savedKeys().map((key) => followTarget(key, types[key])); }
export function setSaved(key: string, label: string, type: FollowType, on: boolean) { const keys = savedKeys().filter((item) => item !== key); const names = { ...savedNames() }; const types = { ...readJson<Record<string, FollowType>>("tv-saved-types", {}) }; if (on) { keys.push(key); names[key] = label; types[key] = type; } else { delete names[key]; delete types[key]; } writeJson("tv-saved-types", types); writeJson("tv-saved-names", names); writeJson("tv-saved", keys); window.dispatchEvent(new Event(SAVED_EVENT)); }
export function clearSavedKey(key: string) { const keys = savedKeys().filter((item) => item !== key); const types = { ...readJson<Record<string, FollowType>>("tv-saved-types", {}) }; delete types[key]; writeJson("tv-saved-types", types); writeJson("tv-saved", keys); window.dispatchEvent(new Event(SAVED_EVENT)); }
export function toast(message: string) { window.dispatchEvent(new CustomEvent("tv:toast", { detail: message })); } export type ReportTarget = { candidateId?: string; page?: string };
export function openReport(target: ReportTarget = {}) { window.dispatchEvent(new CustomEvent("tv:report", { detail: target })); } export type ClientSession = { signedIn: boolean; email: string | null; }; type SessionValue = ClientSession & { clearSession: () => void; refreshSession: () => Promise<void>; follows: Target[] | null; pending: boolean; updateFollow: (target: Target, name: string, on: boolean) => Promise<string | null>; };
const EMPTY: ClientSession = { signedIn: false, email: null }; export const SessionContext = createContext<SessionValue>({ ...EMPTY, clearSession: () => {}, refreshSession: async () => {}, follows: null, pending: false, updateFollow: async () => "Watchlist unavailable.", });
export function useAccount() { const [session, setSession] = useState<ClientSession>(EMPTY); const [follows, setFollows] = useState<Target[] | null>(null); const [pending, setPending] = useState(false); const pendingRef = useRef(false); const generation = useRef(0); const lastCheck = useRef(0); const clearSession = useCallback(() => { generation.current += 1; setSession(EMPTY); }, []);
  const refreshSession = useCallback(async () => { lastCheck.current = Date.now(); const mine = ++generation.current; try { const response = await fetch(withBasePath("/api/auth/session"), { cache: "no-store" }); if (response.status === 401 || response.status === 403) { if (mine === generation.current) setSession(EMPTY); return; } if (!response.ok) return; const body: ClientSession = await response.json();
      if (mine === generation.current) startTransition(() => setSession(body.signedIn ? body : EMPTY)); } catch { } }, []); useEffect(() => { const check = () => { if (document.visibilityState === "visible" && Date.now() - lastCheck.current >= 30000) startTransition(refreshSession); }; startTransition(refreshSession); window.addEventListener("focus", check); document.addEventListener("visibilitychange", check); return () => { generation.current++;
      window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", check); }; }, [refreshSession]); const active = useRef<AbortController | null>(null); useEffect(() => { setFollows(null); pendingRef.current = false; setPending(false); if (!session.signedIn) return; const controller = new AbortController(); active.current = controller; const { signal } = controller; pendingRef.current = true; setPending(true);
    loadFollows(savedTargets, signal, (item) => clearSavedKey(deviceKey(item))).then(({ follows, error }) => { if (signal.aborted) return; setFollows(follows); if (error) toast(error); }).catch(() => { if (!signal.aborted) toast("Could not load your watchlist."); }).finally(() => { if (!signal.aborted) { pendingRef.current = false; setPending(false); } }); return () => controller.abort(); }, [session.signedIn, session.email]);
  const updateFollow = useCallback(async (target: Target, _name: string, on: boolean) => { const signal = active.current?.signal; if (!follows || pendingRef.current || !signal || signal.aborted) return "Watchlist unavailable. Please reload."; pendingRef.current = true; setPending(true); let previous: Target[] | null = null; setFollows((current) => { previous = current; if (!current) return current;
      return on ? (current.some(matches(target)) ? current : [...current, target]) : current.filter((item) => !matches(target)(item)); }); const error = await writeFollow(target, on); if (signal.aborted) return "Your session changed."; if (error) setFollows(previous); else if (!on) clearSavedKey(deviceKey(target)); pendingRef.current = false; setPending(false); return error;
  }, [follows]);
  return useMemo(() => ({ ...session, clearSession, refreshSession, follows, pending, updateFollow }),
    [session, clearSession, refreshSession, follows, pending, updateFollow]); }
export function followHref(follow: Target, states: Record<string, string>): string | null { if (follow.targetType === "race") return `/races/${follow.targetId}`; if (follow.targetType === "candidate") return `/candidates/${follow.targetId}`; if (follow.targetType === "jurisdiction" && states[follow.targetId.toUpperCase()]) return `/states/${follow.targetId.toLowerCase()}`; return null; }
export function useCorrection(source: string | null, raceId?: string, candidateId?: string) { const [pending, setPending] = useState(false); const [status, setStatus] = useState(""); async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (pending) return; const form = event.currentTarget; const data = new FormData(form); const note = String(data.get("note") ?? "").trim(); if (!note) { setStatus("Enter a correction.");
    return; } setPending(true); setStatus(""); try { const response = await postJson("/api/corrections", { raceId, candidateId, website: data.get("website"), note: source && source.length + note.length + 2 <= 2000 ? `${note}\n\n${source}` : note, }); if (response.ok && (await response.json()).stored !== false) { form.reset();
      setStatus("Correction sent."); } else { setStatus(response.status === 429 ? "Too many reports. Try again later." : "Couldn’t send the correction. Try again."); } } catch { setStatus("Couldn’t send the correction. Try again."); } finally { setPending(false); } } return { pending, submit, status }; } export type GuideCounty = { fips: string; name: string; d: string; x:number; y:number; districts: number[]; clerkUrl: string | null; };
function canon(counties: GuideCounty[], value: string): GuideCounty | null { const want = value.trim().toLowerCase().replace(/\s+county$/, ""); return counties.find((county) => county.name.toLowerCase() === want) ?? null; }
export function districtText(districts: number[]): string { return districts.length > 1 ? `House Districts ${districts.join(" and ")}` : `House District ${districts[0]}`; }
function setParams(county: string | null, district: number | null) { const url = new URL(location.href); url.searchParams.delete("change"); if (county) url.searchParams.set("county", county); else url.searchParams.delete("county"); if (district) url.searchParams.set("d", String(district)); else url.searchParams.delete("d"); history.replaceState(history.state, "", url); }
export function useCounty(counties: GuideCounty[]) { const [value, setValue] = useState(""), [shown, setShown] = useState<number[]>([]); const county = canon(counties, value), selected = county?.fips ?? ""; function pick(name: string) { setValue(name); setShown([]); setParams(name, null); } function show(districts: number[]) { if (!county) return;
    savePlace(county.name, districts); setParams(county.name, districts.length === 1 ? districts[0] : null); setShown(districts); } useEffect(() => { const query = new URLSearchParams(location.search), saved = readPlace(); if (query.has("change")) return; const county = canon(counties, query.get("county") ?? saved?.c ?? ""); if (!county) return;
    const district = Number(query.get("d")); setValue(county.name); if (county.districts.includes(district)) setShown([district]); else if (saved?.c === county.name) setShown(saved.d.filter(id => county.districts.includes(id))); else if (county.districts.length === 1) setShown(county.districts); }, [counties]); return { pick, value, selected, shown, show, county }; }
export function districtLine(districts: number[]): string { if (districts.length === 0) return "House district not in our records."; if (districts.length === 1) return `U.S. House District ${districts[0]}.`; return `U.S. House Districts ${districts.slice(0, -1).join(", ")} and ${districts[districts.length - 1]}.`; } export type Level = "federal" | "officers" | "local";
export function zipSelection(payload: Pick<ZipLookupPayload, "state" | "districts">) { const postal = normalizeRegionId("state", payload.state); const district = postal && payload.districts.length === 1 ? normalizeRegionId("district", payload.districts[0]?.district, postal) : null; return { postal, district }; }
export function useDistricts(code: string|null, initial: string|null) {
  const heading=useRef<HTMLHeadingElement>(null)
  const [result,setResult]=useState<{code:string;map:Awaited<ReturnType<typeof districtMapFor>>}>()
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{if(!initial) heading.current?.focus()},[code,initial])
  useEffect(()=>{
    if(!code) return
    let current=true
    districtMapFor(code).catch(()=>null).then(map=>{if(current) setResult({code,map})})
    return ()=>{current=false}
  },[code,attempt])
  function retry(){setResult(undefined);setAttempt(previous=>previous+1)}
  return {map:result?.code===code?result.map:undefined,heading,retry}
}
export function useGeoSelection(kind: RegionKind, initial: string | null, param?: string, postal?: string) { const normalize = (raw: string | number | null) => normalizeRegionId(kind, raw, postal); const [value, setValue] = useState(() => normalize(initial)); useEffect(() => { if (!param) return; const id = normalizeRegionId(kind, new URLSearchParams(location.search).get(param), postal);
    if (id) setValue(id); }, [kind, param, postal]); function select(raw: string | number | null) { const id = normalize(raw); setValue(id); if (!param) return; const url = new URL(location.href); if (id) url.searchParams.set(param, id); else url.searchParams.delete(param); history.replaceState(history.state, "", url); } return [value, select] as const; }
export function districtRegion(postal: string, code: string, row: { d: string; labelX: number; labelY: number; }): GeoRegion { const id = normalizeRegionId("district", code, postal)!; return { id, label: districtLabel(id), short: String(Number(code) || "AL"), d: row.d, x: row.labelX, y: row.labelY }; }
export function countyRegion(row: { fips: string; name: string; d: string; x: number; y: number; }): GeoRegion { return { id: normalizeRegionId("county", row.fips)!, label: row.name, d: row.d, x: row.x, y: row.y }; }
export function raisesKeyboard(target: EventTarget | null): boolean { if (!target || typeof (target as Element).matches !== "function") return false; const element = target as Element; if (element.matches("textarea, [contenteditable=''], [contenteditable='true']")) return true; if (!element.matches("input")) return false; const type = (element.getAttribute("type") ?? "text").toLowerCase(); return !["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"].includes(type); }
export function keyboardOpen(input: { focusedField: boolean; layoutHeight: number; visualHeight: number | null }): boolean { return input.focusedField || (input.visualHeight != null && input.layoutHeight - input.visualHeight > 150); }
export function useKeyboardFlag() { useEffect(() => { const root = document.documentElement; const viewport = window.visualViewport ?? null; const update = () => { const open = keyboardOpen({ focusedField: raisesKeyboard(document.activeElement), layoutHeight: window.innerHeight, visualHeight: viewport ? viewport.height : null, }); if (open) root.dataset.keyboard = "open"; else delete root.dataset.keyboard; };
    const later = () => window.setTimeout(update, 0); document.addEventListener("focusin", update); document.addEventListener("focusout", later); viewport?.addEventListener("resize", update); update(); return () => { document.removeEventListener("focusin", update); document.removeEventListener("focusout", later); viewport?.removeEventListener("resize", update); delete root.dataset.keyboard; }; }, []); }
export function lockScroll(doc: Document) { const root = doc.documentElement; const { overflow, paddingRight } = root.style; const gap = (doc.defaultView?.innerWidth ?? root.clientWidth) - root.clientWidth; if (gap > 0) root.style.paddingRight = gap + (parseFloat(doc.defaultView!.getComputedStyle(root).paddingRight) || 0) + "px"; root.style.overflow = "hidden"; return () => { Object.assign(root.style, { overflow, paddingRight }); }; } export type Axis = "vertical" | "horizontal";
export function moveIndex(key: string, current: number, count: number, axis: Axis = "vertical", disabled: boolean[] = []): number | null { if (count <= 0) return null; const prev = axis === "vertical" ? "ArrowUp" : "ArrowLeft"; const next = axis === "vertical" ? "ArrowDown" : "ArrowRight"; const step = (from: number, dir: 1 | -1) => { for (let i = 1; i <= count; i++) {
    const at = (((from + dir * i) % count) + count) % count; if (!disabled[at]) return at; } return null; }; if (key === next) return step(current < 0 ? -1 : current, 1); if (key === prev) return step(current < 0 ? 0 : current, -1); if (key === "Home") return step(-1, 1); if (key === "End") return step(0, -1); return null; }
export function isOutside(target: Node | null, ...roots: Array<Node | null>): boolean { return !!target && roots.every((root) => !root || !root.contains(target)); }
export function typeahead(labels: string[], query: string, from: number): number | null { const q = query.trim().toLowerCase(); if (!q) return null; const n = labels.length; for (let i = 1; i <= n; i++) { const at = (from + i) % n; if (labels[at].toLowerCase().startsWith(q)) return at; } return null; }
export function useMenu(defaultOpen: boolean, isPanel: boolean) { const id = useId(); const [open, setOpen] = useState(defaultOpen); const root = useRef<HTMLDivElement>(null); const menu = useRef<HTMLDivElement>(null); const button = useRef<HTMLButtonElement>(null); const last = useRef(false); const path = usePathname(); const old = useRef(path); useEffect(() => { if (old.current !== path) setOpen(false); old.current = path; }, [path]);
  function close() { setOpen(false); button.current?.focus(); } useLayoutEffect(() => { const box = menu.current; if (!open || !box) return; const rect = box.getBoundingClientRect(); if (rect.right > innerWidth) box.dataset.align = "end"; const left = box.getBoundingClientRect().left; if (left < 12) box.style.translate = 12 - left + "px 0"; if (rect.bottom > innerHeight && rect.top > innerHeight / 2) box.dataset.side = "top";
    const nodes = box.querySelectorAll<HTMLElement>(isPanel ? "a[href],button:enabled,input:enabled,[tabindex='0']" : "[role=menuitem]:not(:disabled)"); (nodes[last.current ? nodes.length - 1 : 0] ?? box).focus(); function outside(e: PointerEvent) { if (isOutside(e.target as Node, root.current)) setOpen(false); } document.addEventListener("pointerdown", outside); return () => document.removeEventListener("pointerdown", outside); }, [open, isPanel]); return { id, open, setOpen, root, menu, button, last, close }; }
export function useSheet(open: boolean, onClose: () => void) { const id = useId(); const dialog = useRef<HTMLDialogElement>(null); const path = usePathname(); const previous = useRef(path); useEffect(() => { if (previous.current !== path && open) onClose(); previous.current = path; }, [path, open, onClose]);
  useEffect(() => { if (!open) return; const el = dialog.current!; const before = document.activeElement as HTMLElement; const restore = lockScroll(document); el.showModal(); (el.querySelector<HTMLInputElement>("input[data-autofocus]") ?? el.querySelector("button"))?.focus(); return () => { if (el.open) el.close(); restore(); before?.focus(); }; }, [open]); return { id, dialog }; }
export function useOffscreen(ref: RefObject<HTMLDivElement | null>) { const [away, setAway] = useState(false); useEffect(() => { const node = ref.current; if (!node) return; let onScreen = true; const sync = () => setAway(document.hidden || !onScreen);
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => ((onScreen = Boolean(entry?.isIntersecting)), sync())) : null; observer?.observe(node); document.addEventListener("visibilitychange", sync); return () => { observer?.disconnect(); document.removeEventListener("visibilitychange", sync); }; }, [ref]); return away; }
function saveData(): boolean { const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; }; }).connection; return Boolean(connection?.saveData) || connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g"; }
export function useFilm(targetId: string) { const videoRef = useRef<HTMLVideoElement>(null); const [load, setLoad] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let cancel = () => {};
    const eligible = () => desktop.matches && !motion.matches && !saveData();
    function schedule() {
      cancel();
      if (!eligible()) {
        setLoad(false);
        return;
      }
      if (document.readyState !== "complete" || document.visibilityState !== "visible" || videoRef.current) return;
      const start = () => {
        if (!eligible() || document.hidden || videoRef.current) return;
        setLoad(true);
      };
      if (window.requestIdleCallback) {
        const id = window.requestIdleCallback(start, { timeout: 2500 });
        cancel = () => window.cancelIdleCallback(id);
      } else {
        const timer = window.setTimeout(start, 1200);
        cancel = () => window.clearTimeout(timer);
      }
    }
    const listeners: [EventTarget, string][] = [[window, "load"], [document, "visibilitychange"], [desktop, "change"], [motion, "change"]];
    for (const [target, event] of listeners) target.addEventListener(event, schedule);
    schedule();
    return () => {
      cancel();
      for (const [target, event] of listeners) target.removeEventListener(event, schedule);
    };
  }, []);
  useEffect(() => {
    const video = videoRef.current, target = document.getElementById(targetId);
    if (!load || !video || !target) return;
    let seen = false;
    const sync = () => {
      if (shouldPlayFilm({ tabHidden: document.hidden, heroOnScreen: seen })) {
        video.muted = true;
        video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    };
    const io = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; sync(); }, { threshold: 0.2 });
    io.observe(target);
    document.addEventListener("visibilitychange", sync);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [load, targetId]);
  return { videoRef, load };
}
export type FeedRace = { raceId: string; title: string; district: number | null; }; export type FeedCard = FeedItem & { lean: FeedLean; level: FeedLevel; districtPage: boolean; }; const emptyFilters = { mine: false, level: "", lean: "", source: "", topic: "", race: "", query: "", more: false };
export function useNews(items: FeedCard[], races: FeedRace[], topics: ReadonlyArray<{ id: string; label: string }>, place: Place | null) { const [filters, setFilters] = useState(emptyFilters); const { mine, level, lean, source, topic, race, query, more } = filters; const update = (values: Partial<typeof filters>) => setFilters(current => ({ ...current, ...values })); useEffect(() => {
  const race = new URLSearchParams(location.search).get("race"); if (race && races.some(row => row.raceId === race)) setFilters(current => ({ ...current, race, more: true })); }, [races]); const myRaces = useMemo(() => { if (!place?.d.length) return null; return races.filter((row) => row.district == null || place.d.includes(row.district)).map((row) => row.raceId); }, [place, races]);
  const sources = useMemo(() => [...new Set(items.map((item) => item.source))], [items]); const used = topics.filter((row) => items.some((item) => item.cats.includes(row.id))); const words = query.trim().toLowerCase(); const chooseRace = (value: string) => { update({ race: value }); const url = new URL(location.href); if (value) url.searchParams.set("race", value); else url.searchParams.delete("race");
    history.replaceState(history.state, "", url); }; const reset = () => { setFilters(emptyFilters); chooseRace(""); }; const filtered = mine || level || lean || source || topic || race || words; const headlines = items.filter((item) => !item.districtPage); const passes = (item: FeedCard) => { const ids = item.races.map((row) => row.raceId); if (mine && myRaces && ids.length && !ids.some((id) => myRaces.includes(id))) return false;
    if (level && item.level !== level) return false; if (lean && item.lean.side !== lean) return false; if (source && item.source !== source) return false; if (topic && !item.cats.includes(topic)) return false; if (race && !ids.includes(race)) return false; if (words && !`${item.title} ${item.source}`.toLowerCase().includes(words)) return false; return true; };
    const shown = headlines.filter(passes); const pages = items.filter((item) => item.districtPage && passes(item)); const extra = [race, source, topic].filter(Boolean).length; return { mine, level, lean, source, topic, race, query, more, update, myRaces, sources, used, chooseRace, reset, filtered, headlines, shown, pages, extra }; } type Mode = "sign-in" | "create" | "confirm";
function postJson(path: string, body: unknown) {
  return fetch(withBasePath(path), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}
async function readResponseJson(response: Response): Promise<{ message?: string; }> { try { const body = await response.json(); return body && typeof body === "object" ? (body as { message?: string; }) : {}; } catch { return {}; } }
export function useSignIn(returnTo?: string | null) { const [mode, setMode] = useState<Mode>("sign-in"); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [code, setCode] = useState(""); const [message, setMessage] = useState<string | null>(null); const [busy, setBusy] = useState(false); async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(null); try { const endpoint = mode === "sign-in" ? "sign-in" : "sign-up"; const response = await postJson(`/api/auth/${endpoint}`, mode === "confirm" ? { email, code } : { email, password }); const body = await readResponseJson(response);
      if (!response.ok) { const fallback = { confirm: "That code does not match.", create: "Could not create the account.", "sign-in": "Email or password is incorrect." }; setMessage(body.message ?? fallback[mode]); return; } if (mode !== "sign-in") { setMode(mode === "create" ? "confirm" : "sign-in"); setMessage(mode === "create" ? "Enter the code sent to your email." : "Email confirmed. Sign in.");
        return; } window.location.assign(withBasePath(returnTo ?? "/account")); } catch { setMessage("Sign-in is unavailable."); } finally { setBusy(false); } } return { mode, setMode, email, setEmail, password, setPassword, code, setCode, message, busy, onSubmit }; } type Claim = { text: string; }; type Summary = { mode: "ai" | "records"; differ: Claim[]; agree: Claim[]; };
export function useSummary(race: string) { const [result, setResult] = useState<{ race: string; summary: Summary | null; }>(); useEffect(() => { const controller = new AbortController(); const { signal } = controller; async function load() { const url = withBasePath(`/api/compare?race=${encodeURIComponent(race)}`); try { const response = await fetch(url, { signal, headers: { accept: "application/json" } });
        const data: Summary | null = response.ok ? await response.json() : null; const summary = data?.mode === "ai" && (data.agree.length || data.differ.length) ? data : null; if (!signal.aborted) setResult({ race, summary }); } catch { if (!signal.aborted) setResult({ race, summary: null }); } } void load(); return () => controller.abort(); }, [race]); return result?.race === race ? result.summary : undefined; }
export function useVisits() { const path = usePathname(); useEffect(() => { if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return; let active = true; void navigator.serviceWorker.register(withBasePath("/sw.js")).then(() => navigator.serviceWorker.ready).then(({ active: worker }) => { if (!active) return; worker?.postMessage({ type: "visit", resources: performance.getEntriesByType("resource").map(({ name }) => name) }); }).catch(() => undefined); return () => { active = false; }; }, [path]); return null; }
type Pageview = { path: string; title: string; event: false; referrer: string }; declare global { interface Window { goatcounter?: { no_onload: boolean; allow_local: boolean; count?: (pageview: Pageview) => void; }; } } const basePath = normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);
export function usePageviews() { const pathname = usePathname(); const [enabled, setEnabled] = useState(false); const [ready, setReady] = useState(false); const lastPath = useRef<string | null>(null); const pending = useRef<string[]>([]); useEffect(() => { const { hostname, protocol } = window.location; if (protocol === "file:" || !isGoatCounterHostname(hostname)) return;
    window.goatcounter ??= { no_onload: true, allow_local: false }; setEnabled(true); }, []); useEffect(() => { if (!enabled || pathname == null) return; const path = normalizeGoatCounterPath(window.location.pathname, basePath); if (lastPath.current !== path) { lastPath.current = path; pending.current.push(path); sendCityPageview(path, window); } const counter = window.goatcounter; if (!ready || !counter?.count) return;
    for (const queuedPath of pending.current.splice(0)) { counter.count({ path: queuedPath, title: "THE VOTE", event: false, referrer: "" }); } }, [enabled, pathname, ready]); return { enabled, setReady }; } export type MatchRace = { raceId: string; title: string; }; export type Match = { label: string; raceIds: string[]; } | { label: string; outside: string; races: MatchRace[]; };
export function zipInputCode(value: string): string | null { const trimmed = value.trim(); if (!/^\d{5}(?:-\d{4})?$/.test(trimmed)) return null; return normalizeZip(trimmed); }
export function zipMatch(payload: ZipLookupPayload, races: Record<string, ZipRace>): Match | null { const { zip, state, districts, senateRaceId } = payload; if (!state || !HOUSE_SEATS[state] || !districts.length) { return null; } const numbers = districts.map((row) => Number(row.district)); const label = numbers.length > 1 ? `ZIP ${zip} touches ${stateName(state)}’s Districts ${numbers.join(" and ")}. Your street address decides which one is yours.` : `ZIP ${zip} is in ${stateName(state)}’s ${numbers[0] === 0 ? "at-large" : ordinal(numbers[0])} Congressional District.`;
  if (state !== "KY") { const federal = (payload.races ?? []).map((race) => ({ raceId: race.raceId, title: race.title })); return { label, outside: state, races: federal }; } return { label, raceIds: [senateRaceId, ...districts.map((row) => row.raceId)].filter((raceId): raceId is string => Boolean(raceId && races[raceId])) }; }
export function useZip(cycle: number, races: Record<string, ZipRace>, onMatch?: (state:string,district:string|null)=>void) { const [value, setValue] = useState(""); const [pending, setPending] = useState(false); const [error, setError] = useState<string | null>(null); const [match, setMatch] = useState<Match | null>(null); const flight = useRef(0); const inputRef = useRef<HTMLInputElement>(null); async function submit() { const zip = zipInputCode(value); setMatch(null);
    if (!zip) { setError("Enter a 5-digit ZIP code."); return; } if (zip === "00000") { setError("That ZIP did not match a district."); return; } const ticket = ++flight.current; setPending(true); setError(null); const result = await settleZipLookup(findRacesByZip(zip, cycle).catch(() => ({ ok: false as const, reason: "unavailable" as const, message: null }))); if (ticket !== flight.current) return; setPending(false);
    if (!result.ok) { setError(zipLookupErrorCopy(result)); return; } const found = zipMatch(result.payload, races); if (found) { setMatch(found);
      const {postal,district}=zipSelection(result.payload)
      if(onMatch && postal) onMatch(postal,district)
      else window.dispatchEvent(new CustomEvent("vote:zip", { detail: result.payload })); } else setError("That ZIP did not match a district in the 50 states."); } return { value, setValue, match, setMatch, pending, setPending, error, setError, flight, inputRef, submit }; }
