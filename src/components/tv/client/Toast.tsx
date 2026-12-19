"use client";

import { useEffect, useState } from "react";

export function Toast() {
  const [message, setMessage] = useState("");
  const [shown, setShown] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onToast = (event: Event) => {
      setMessage(String((event as CustomEvent).detail ?? ""));
      setShown(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShown(false), 2600);
    };
    window.addEventListener("tv:toast", onToast);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("tv:toast", onToast);
    };
  }, []);

  return (
    <div className={shown ? "toast fixed left-[50%] bottom-[32px] [transform:translate(-50%,_24px)] [background:var(--navy-9)] text-(--on-navy) [padding:12px_20px] rounded-[999px] text-[16px] font-semibold [opacity:0] pointer-events-none [transition:opacity_.2s,_transform_.2s] z-[90] [&.show]:[opacity:1] [&.show]:[transform:translate(-50%,_0)] [@media(max-width:760px)]:[bottom:calc(88px_+_env(safe-area-inset-bottom))] show" : "toast fixed left-[50%] bottom-[32px] [transform:translate(-50%,_24px)] [background:var(--navy-9)] text-(--on-navy) [padding:12px_20px] rounded-[999px] text-[16px] font-semibold [opacity:0] pointer-events-none [transition:opacity_.2s,_transform_.2s] z-[90] [&.show]:[opacity:1] [&.show]:[transform:translate(-50%,_0)] [@media(max-width:760px)]:[bottom:calc(88px_+_env(safe-area-inset-bottom))]"} role="status" aria-live="polite">{message}</div>
  );
}
