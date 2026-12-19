"use client";
import { Button } from "@/components/ui";

import { useEffect, useState } from "react";
import { useSession } from "@/components/site/SessionProvider";
import { followTarget, matches } from "@/lib/users/follow-keys";
import type { FollowType } from "@/lib/users/follows";
import { Icon } from "@/components/ui/Icon";
import { SAVED_EVENT, savedKeys, toast, setSaved } from "./device";

export function FollowButton({ id, name, type, label = "Follow", className = "follow" }: { type?: FollowType; id: string; name: string; label?: string; className?: string }) {
  const { signedIn, follows, pending, updateFollow } = useSession();
  const target = followTarget(id, type);
  const [local, setOn] = useState(false);

  const on = signedIn && follows ? follows.some(matches(target)) : local;

  useEffect(() => {
    const sync = () => setOn(savedKeys().includes(id));
    sync();
    window.addEventListener(SAVED_EVENT, sync);
    return () => window.removeEventListener(SAVED_EVENT, sync);
  }, [id]);

  return (
    <Button
      className={className}
      type="button"
      aria-pressed={on}
      size="sm" loading={signedIn && pending}
      onClick={async () => {
        const next = !on;
        if (signedIn) {
          const error = await updateFollow(target, name, next);
          toast(error ?? (next ? "Following. Saved to your account." : "Unfollowed. Removed from your account."));
          return;
        }
        setSaved(id, name, target.targetType, next);
        setOn(next);
        toast(next ? "Following. Saved on this device." : "Unfollowed. Removed from this device.");
      }}
    >
      <Icon name={on ? "check" : "star"} size="sm" />
      <span>{on ? "Following" : label}</span>
    </Button>
  );
}
