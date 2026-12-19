"use client";
import { Button, DropdownMenu, Icon, Input, TextLink } from "@/components/ui"; import { signOutAction } from "@/lib/actions"; import { savedNames } from "@/lib/device";
import { Follow, Target, deviceKey, matches } from "@/lib/site"; import { ReactNode, startTransition, useContext } from "react";
export function SignOutForm() { const { clearSession } = useSession(); return (<form action={() => { clearSession(); return signOutAction(); }}><Button variant="ghost" size="sm" type="submit">Sign out</Button></form>); }
export function AccountMenu({ drawer = false }: { drawer?: boolean; }) { const { signedIn, email, clearSession } = useSession(); const icon = <Icon name="user" size="sm" />;
  if (!signedIn || !email) { return drawer ? <TextLink href="/sign-in">Sign in</TextLink> : (<Button variant="secondary" size="sm" href="/sign-in" className="signin whitespace-nowrap">{icon}<span>Sign in</span></Button>); }
  const links = (<><p className="p-3">{email}</p><TextLink href="/account">My watchlist</TextLink><SignOutForm /></>);
  return drawer ? links : (<DropdownMenu label="Account" size="sm" triggerVariant="secondary" triggerClassName="signin whitespace-nowrap" trigger={<>{icon}<span>Account</span></>} align="end" header={<p className="ui-menu-h">{email}</p>} items={[ { kind: "link", label: "My watchlist", href: "/account", icon: "star" }, { kind: "divider" }, { kind: "button", label: "Sign out", onSelect: () => { clearSession(); startTransition(signOutAction); } } ]} />); }

import { SessionContext, useAccount, useAlerts, followHref } from "@/lib/useAccount";
export const useSession = () => useContext(SessionContext);
export function SessionProvider({ children }: { children: ReactNode }) {
  const account = useAccount();
  return <SessionContext.Provider value={account}>{children}</SessionContext.Provider>; }

export function AccountPanel({ email, states, follows, loadError, emailEnabled, }: { email: string; states: Record<string, string>; follows: Array<Follow & { label: string; }>; emailEnabled: boolean | null; loadError: boolean; }) {
  const session = useSession(); const account = session.email === email ? session.follows : null;
  const names = account ? savedNames() : {};
  const saved = account?.map((item) => ({ ...item, label: follows.find(matches(item))?.label ?? (item.targetType === "jurisdiction" ? states[item.targetId.toUpperCase()] : names[deviceKey(item)]) ?? item.targetId, })) ?? follows;
  const { alerts, busy, toggleAlerts, message, setMessage } = useAlerts(loadError, emailEnabled);
  async function unfollow(follow: Target) { setMessage(await session.updateFollow(follow, "", false)); }

  return (<div className="card space-y-5 my-6 max-w-3xl"><SignOutForm /><p>{email}</p>
      {alerts !== null ? (<Button variant={alerts ? "primary" : "ghost"} type="button" aria-pressed={alerts} aria-disabled={busy} onClick={toggleAlerts}>Email me about what I follow</Button>) : null}
      {saved.length === 0 ? (<p><TextLink href="/">Find races to follow</TextLink></p>) : (<ul className="plain-list">{saved.map((follow) => {
            const href = followHref(follow, states);
            return (<li className="flex flex-wrap justify-between items-center gap-3" key={`${follow.targetType}:${follow.targetId}`}>
                {href ? <Button variant="ghost" href={href}>{follow.label}</Button> : follow.label}{" "}
                <Button variant="secondary" type="button" disabled={!account || session.pending} aria-label={`Remove ${follow.label}`} onClick={() => unfollow(follow)} >Remove</Button></li>); })}
        </ul>)}
      {message ? <p role="status" className="card mt-4">{message}</p> : null}</div>); }

import { useSignIn } from "@/lib/useSignIn";
export function SignInForm({ configured, googleError, googleUrl = null, returnTo }: { configured: boolean; googleError?: boolean; googleUrl?: string | null; returnTo?: string | null; }) {
  const { mode, setMode, email, setEmail, password, setPassword, code, setCode, message, busy, onSubmit } = useSignIn(returnTo);
  const banner = googleError && <p role="alert" className="card mt-4">Google sign-in didn&apos;t finish. Please try again.</p>;

  if (!configured) { return <>{banner}<p className="card mt-4">Sign-in unavailable.</p></>; }

  const title = mode === "create" ? "Create account" : mode === "confirm" ? "Confirm email" : "Sign in";

  return (<form className="card space-y-5 mt-8" onSubmit={onSubmit}>{banner}
      {googleUrl ? (<p><Button variant="primary" href={googleUrl} reloadDocument>Continue with Google</Button></p>) : null}
      <p>Use your email and a password.</p>
      <Input label="Email" id="email" name="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
      {mode === "confirm" ? (<Input label="Code" id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(event) => setCode(event.target.value)} />) : (<Input label="Password" id="password" name="password" type="password" autoComplete={mode === "create" ? "new-password" : "current-password"} required minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} />)}
      <Button variant="primary" type="submit" loading={busy} fullWidth>{title}</Button>{message ? (<p role="status" className="card mt-4">{message}</p>) : null}
      {mode === "sign-in" ? (<Button variant="ghost" type="button" onClick={() => setMode("create")}>Create an account</Button>) : (<Button variant="ghost" type="button" onClick={() => setMode("sign-in")}>Back to sign in</Button>)}</form>); }
