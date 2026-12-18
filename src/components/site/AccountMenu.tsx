"use client";

import Link from "next/link";
import { signOutAction } from "@/lib/auth/actions";
import { useSession } from "./SessionProvider";
import { PopMenu } from "../tv/client/PopMenu";
import { Icon } from "../tv/Icon";

export function SignOutForm() {
  const { clearSession } = useSession();
  return (
    <form action={() => {
      clearSession();
      return signOutAction();
    }}>
      <button className="btn ghost sm" type="submit">Sign out</button>
    </form>
  );
}

export function AccountMenu({ drawer = false }: { drawer?: boolean }) {
  const { signedIn, email, admin } = useSession();
  const icon = <Icon name="user" size="sm" />;
  if (!signedIn || !email) {
    return drawer ? <Link href="/sign-in">Sign in</Link> : (
      <Link href="/sign-in" className="signin nav-signin">{icon}<span>Sign in</span></Link>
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
    <PopMenu label="Account" kind="dialog" className="menu account-menu" buttonClass="signin nav-signin" button={<>{icon}<span>Account</span></>}>
      {links}
    </PopMenu>
  );
}
