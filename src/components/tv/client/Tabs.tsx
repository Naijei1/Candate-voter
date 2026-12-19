"use client";
import { Tabs as UiTabs } from "@/components/ui";
import { useEffect, useState, type ReactNode } from "react";
export type TabPanel = { id: string; label: string; panel: ReactNode; };
export function Tabs({ label, tabs, param = "tab", listClass = "tabs", aliases, }: { label: string; tabs: TabPanel[]; param?: string; listClass?: string; aliases?: Record<string, string>; }) {
  const [active, setActive] = useState(tabs[0]?.id ?? ""); useEffect(() => { const sync = () => { const params=new URLSearchParams(location.search);
      const raw = params.get(param) ?? (param==="view" && params.has("district") ? "congressional" : null); const wanted = raw && aliases?.[raw] ? aliases[raw] : raw;
      setActive(tabs.some((tab) => tab.id === wanted) ? (wanted as string) : (tabs[0]?.id ?? "")); }; sync(); window.addEventListener("popstate", sync); return () => window.removeEventListener("popstate", sync);
  }, [tabs, param, aliases]); const choose = (id: string) => { setActive(id); const url = new URL(location.href); if (id === tabs[0]?.id && !url.searchParams.has("district")) url.searchParams.delete(param); else url.searchParams.set(param, id);
    history.replaceState(history.state, "", url); }; return <UiTabs label={label} tabs={tabs} idBase="pn" value={active} onChange={choose} variant={listClass === "seg" ? "segmented" : "underline"} />; }
