"use client";

import { useEffect, useState } from "react";

export function OfflineNotice() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  if (!offline) return null;
  return (
    <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] offline pt-[16px]" role="status">
      <div className="empty sm">
        <p className="empty-t [font:700_22px/1.2_var(--serif)]">You are offline.</p>
        <p>Pages you opened before are saved on this device. New data loads when you reconnect.</p>
      </div>
    </div>
  );
}
