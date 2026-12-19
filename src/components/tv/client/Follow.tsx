"use client";
import { Button } from "@/components/ui";
import { useEffect, useState, type ReactNode } from "react";
import { useSession } from "@/components/site/SessionProvider";
import { followTarget, matches } from "@/lib/users/follow-keys";
import { type FollowType } from "@/lib/users/follows";
import { Icon } from "@/components/ui/Icon";
import { SAVED_EVENT, savedKeys, toast, setSaved, PLACE_EVENT, placeHref, readPlace, type Place } from "@/components/tv/client/device";
import { NavigationLink as Link } from "@/components/ui/TextLink";

function listen(events: string[], sync: () => void) {
  sync();
  events.forEach(event => window.addEventListener(event, sync));
  return () => events.forEach(event => window.removeEventListener(event, sync));
}

export function FollowButton({ id, name, type, label = "Follow", className = "follow" }: { type?: FollowType; id: string; name: string; label?: string; className?: string }) {
  const { signedIn, follows, pending, updateFollow } = useSession();
  const target = followTarget(id, type);
  const [local, setOn] = useState(false);

  const on = signedIn && follows ? follows.some(matches(target)) : local;

  useEffect(() => listen([SAVED_EVENT], () => setOn(savedKeys().includes(id))), [id]);

  return (<Button className={className} type="button" aria-pressed={on} size="sm" loading={signedIn && pending} onClick={async () => {
        const next = !on;
        if (signedIn) {
          const error = await updateFollow(target, name, next);
          toast(error ?? (next ? "Following. Saved to your account." : "Unfollowed. Removed from your account."));
          return;
        }
        setSaved(id, name, target.targetType, next);
        setOn(next);
        toast(next ? "Following. Saved on this device." : "Unfollowed. Removed from this device.");
      }}>
      <Icon name={on ? "check" : "star"} size="sm" />
      <span>{on ? "Following" : label}</span></Button>);
}

export function usePlace(): Place | null {
  const [place, setPlace] = useState<Place | null>(null);
  useEffect(() => listen([PLACE_EVENT, "storage"], () => setPlace(readPlace())), []);
  return place;
}

export function YoursLink({ className, children, ...rest }: { className?: string; children: ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) { const place = usePlace(); return (<Link className={className} href={placeHref(place)} {...rest}>{children}</Link>); }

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
    return () => { clearTimeout(timer); window.removeEventListener("tv:toast", onToast); };
  }, []);

  return (<div className={`toast fixed left-[50%] bottom-[32px] [transform:translate(-50%,_24px)] [background:var(--navy-9)] text-(--on-navy) [padding:12px_20px] rounded-ui text-[16px] font-semibold [opacity:0] pointer-events-none [transition:opacity_.2s,_transform_.2s] z-[90] ${shown ? "show" : ""}`} role="status" aria-live="polite">{message}</div>);
}

export function OfflineNotice() {
  const [offline, setOffline] = useState(false);
  useEffect(() => listen(["online", "offline"], () => setOffline(!navigator.onLine)), []);
  if (!offline) return null;
  return (<div className="wrap offline pt-[16px]" role="status"><div className="empty sm"><p className="empty-t">You are offline.</p><p>Pages you opened before are saved on this device. New data loads when you reconnect.</p></div></div>);
}
