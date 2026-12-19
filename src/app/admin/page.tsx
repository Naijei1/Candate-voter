import { PageShell } from "@/components/page/PageShell"; import { Button } from "@/components/ui"; import { currentUser, isAdmin } from "@/lib/auth/index";
export const dynamic = "force-dynamic";
export default async function Admin() { const user = await currentUser(); const status = !user ? "Sign in with an admin account." : isAdmin(user) ? `Signed in as ${user.email}.` : "This page is limited to admin accounts.";
  return <PageShell title="Admin" lede={status}>{!user && <Button href="/sign-in">Sign in</Button>}</PageShell>; }
