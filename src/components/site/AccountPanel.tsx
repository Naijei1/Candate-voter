"use client";
import { Button } from "@/components/ui";

import { withBasePath } from "@/lib/base-path";
import { SignOutForm } from "./AccountMenu";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "./SessionProvider";
import { savedNames } from "../tv/client/device";
import { deviceKey, matches, type Target } from "@/lib/users/follow-keys";
import type { Follow } from "@/lib/users/follows";

export function AccountPanel({
  email,
  states,
  follows,
  loadError,
  emailEnabled,
}: {
  email: string;
  states: Record<string, string>;
  follows: Array<Follow & { label: string; }>;
  emailEnabled: boolean | null;
  loadError: boolean;
}) {
  const session = useSession();
  const account = session.email === email ? session.follows : null;
  const names = account ? savedNames() : {};
  const saved = account?.map((item) => ({
    ...item,
    label: follows.find(matches(item))?.label ??
      (item.targetType === "jurisdiction" ? states[item.targetId.toUpperCase()] : names[deviceKey(item)]) ?? item.targetId,
  })) ?? follows;
  const [message, setMessage] = useState<string | null>(loadError ? "Watchlist unavailable." : null);
  const [alerts, setAlerts] = useState(emailEnabled);
  const [busy, setBusy] = useState(false);

  async function toggleAlerts() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(withBasePath("/api/alerts/email"), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: !alerts }),
      });
      if (!response.ok) throw new Error("Alert update unavailable");
      setAlerts(!alerts);
      if (!alerts) setMessage("Check your email to confirm alerts.");
    } catch {
      setMessage("Could not update email alerts.");
    } finally {
      setBusy(false);
    }
  }

  async function unfollow(follow: Target) {
    setMessage(await session.updateFollow(follow, "", false));
  }

  return (
    <div>
      <SignOutForm />
      <p>{email}</p>
      {alerts !== null ? (
        <Button variant={alerts ? "primary" : "ghost"} type="button" aria-pressed={alerts} aria-disabled={busy} onClick={toggleAlerts}>
          Email me about what I follow
        </Button>
      ) : null}
      {saved.length === 0 ? (
        <p>
          <Link href="/">Find races to follow</Link>
        </p>
      ) : (
        <ul className="plain-list [&.admin-l]:mt-[24px] [&.admin-l]:[border-top:1px_solid_var(--border)] [&.admin-l]:max-w-[none] [&.admin-l_li]:max-w-[none] [&.admin-l_li]:[border-bottom:1px_solid_var(--border)] [&.admin-l_a]:flex [&.admin-l_a]:items-center [&.admin-l_a]:min-h-[56px] [&.admin-l_a]:font-semibold">
          {saved.map((follow) => {
            const href = followHref(follow, states);
            return (
              <li key={`${follow.targetType}:${follow.targetId}`}>
                {href ? <Button variant="ghost" href={href}>{follow.label}</Button> : follow.label}{" "}
                <Button
                  variant="danger"
                  type="button"
                  disabled={!account || session.pending}
                  aria-label={`Remove ${follow.label}`}
                  onClick={() => unfollow(follow)}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {message ? <p role="status" className="notice [padding:12px_16px] rounded-[12px] [background:var(--surface)] text-(--text) [&_p]:max-w-[none]">{message}</p> : null}
    </div>
  );
}

function followHref(follow: Target, states: Record<string, string>): string | null {
  if (follow.targetType === "race") return `/races/${follow.targetId}`;
  if (follow.targetType === "candidate") return `/candidates/${follow.targetId}`;
  if (follow.targetType === "jurisdiction" && states[follow.targetId.toUpperCase()]) return `/states/${follow.targetId.toLowerCase()}`;
  return null;
}
