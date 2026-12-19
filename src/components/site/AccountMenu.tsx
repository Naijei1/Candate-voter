"use client";
import { Button, DropdownMenu } from "@/components/ui";
import { startTransition } from "react";


import Link from "next/link";
import { signOutAction } from "@/lib/auth/actions";
import { useSession } from "./SessionProvider";
import { Icon } from "../ui/Icon";

export function SignOutForm() {
  const { clearSession } = useSession();
  return (
    <form action={() => {
      clearSession();
      return signOutAction();
    }}>
      <Button variant="ghost" size="sm" type="submit">Sign out</Button>
    </form>
  );
}

export function AccountMenu({ drawer = false }: { drawer?: boolean; }) {
  const { signedIn, email, admin, clearSession } = useSession();
  const icon = <Icon name="user" size="sm" />;
  if (!signedIn || !email) {
    return drawer ? <Link href="/sign-in">Sign in</Link> : (
      <Button variant="ghost" size="sm" href="/sign-in" className="signin nav-signin">{icon}<span>Sign in</span></Button>
    );
  }
  const links = (
    <>
      <p className="account-email">{email}</p>
      <Link href="/account">My watchlist</Link>
      {admin && <Link href="/admin">Admin</Link>}
      <SignOutForm />
    </>
  );
  return drawer ? links : (
    <DropdownMenu label="Account" triggerClassName="signin nav-signin" trigger={<>{icon}<span>Account</span></>} align="end" header={<p className="ui-menu-h">{email}</p>} items={[
      { kind: "link", label: "My watchlist", href: "/account", icon: "star" },
      ...(admin ? [{ kind: "link" as const, label: "Admin", href: "/admin" }] : []),
      { kind: "divider" }, { kind: "button", label: "Sign out", danger: true, onSelect: () => { clearSession(); startTransition(signOutAction); } }
    ]} />
  );
}
