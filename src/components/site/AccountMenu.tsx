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
      <Button variant="ghost" size="sm" href="/sign-in" className="signin inline-flex items-center min-h-[44px] ml-[8px] [padding:0_16px] rounded-[999px] [border:1.5px_solid_#fff] text-(--text) [font:600_14px/1_var(--sans)] no-underline whitespace-nowrap [&:hover]:[background:#fff] [&:hover]:[color:#1B1E22] [&_.ic]:hidden [@media(max-width:600px)]:w-[44px] [@media(max-width:600px)]:h-[44px] [@media(max-width:600px)]:min-h-[44px] [@media(max-width:600px)]:ml-0 [@media(max-width:600px)]:p-0 [@media(max-width:600px)]:justify-center [@media(max-width:600px)]:[border:0] [@media(max-width:600px)]:[&_.ic]:block [@media(max-width:600px)]:[&_span]:absolute [@media(max-width:600px)]:[&_span]:w-[1px] [@media(max-width:600px)]:[&_span]:h-[1px] [@media(max-width:600px)]:[&_span]:overflow-hidden [@media(max-width:600px)]:[&_span]:[clip:rect(0_0_0_0)] [@media(max-width:600px)]:[&_span]:whitespace-nowrap nav-signin [background:transparent] rounded-[12px] cursor-pointer">{icon}<span>Sign in</span></Button>
    );
  }
  const links = (
    <>
      <p className="wrap-anywhere [padding:10px_12px]">{email}</p>
      <Link href="/account">My watchlist</Link>
      {admin && <Link href="/admin">Admin</Link>}
      <SignOutForm />
    </>
  );
  return drawer ? links : (
    <DropdownMenu label="Account" triggerClassName="signin inline-flex items-center min-h-[44px] ml-[8px] [padding:0_16px] rounded-[999px] [border:1.5px_solid_#fff] text-(--text) [font:600_14px/1_var(--sans)] no-underline whitespace-nowrap [&:hover]:[background:#fff] [&:hover]:[color:#1B1E22] [&_.ic]:hidden [@media(max-width:600px)]:w-[44px] [@media(max-width:600px)]:h-[44px] [@media(max-width:600px)]:min-h-[44px] [@media(max-width:600px)]:ml-0 [@media(max-width:600px)]:p-0 [@media(max-width:600px)]:justify-center [@media(max-width:600px)]:[border:0] [@media(max-width:600px)]:[&_.ic]:block [@media(max-width:600px)]:[&_span]:absolute [@media(max-width:600px)]:[&_span]:w-[1px] [@media(max-width:600px)]:[&_span]:h-[1px] [@media(max-width:600px)]:[&_span]:overflow-hidden [@media(max-width:600px)]:[&_span]:[clip:rect(0_0_0_0)] [@media(max-width:600px)]:[&_span]:whitespace-nowrap nav-signin [background:transparent] rounded-[12px] cursor-pointer" trigger={<>{icon}<span>Account</span></>} align="end" header={<p className="ui-menu-h">{email}</p>} items={[
      { kind: "link", label: "My watchlist", href: "/account", icon: "star" },
      ...(admin ? [{ kind: "link" as const, label: "Admin", href: "/admin" }] : []),
      { kind: "divider" }, { kind: "button", label: "Sign out", danger: true, onSelect: () => { clearSession(); startTransition(signOutAction); } }
    ]} />
  );
}
