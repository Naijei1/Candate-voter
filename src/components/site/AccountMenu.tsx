"use client";
import { TextLink } from "@/components/ui/TextLink";
import { Button, DropdownMenu } from "@/components/ui";
import { startTransition } from "react";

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
    return drawer ? <TextLink href="/sign-in">Sign in</TextLink> : (
      <Button variant="secondary" size="sm" href="/sign-in" className="signin whitespace-nowrap">{icon}<span>Sign in</span></Button>
    );
  }
  const links = (
    <>
      <p className="wrap-anywhere [padding:10px_12px]">{email}</p>
      <TextLink href="/account">My watchlist</TextLink>
      {admin && <TextLink href="/admin">Admin</TextLink>}
      <SignOutForm />
    </>
  );
  return drawer ? links : (
    <DropdownMenu label="Account" size="sm" triggerVariant="secondary" triggerClassName="signin whitespace-nowrap" trigger={<>{icon}<span>Account</span></>} align="end" header={<p className="ui-menu-h">{email}</p>} items={[
      { kind: "link", label: "My watchlist", href: "/account", icon: "star" },
      ...(admin ? [{ kind: "link" as const, label: "Admin", href: "/admin" }] : []),
      { kind: "divider" }, { kind: "button", label: "Sign out", onSelect: () => { clearSession(); startTransition(signOutAction); } }
    ]} />
  );
}
