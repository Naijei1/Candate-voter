import { PageShell } from "@/components/page/PageShell";
import { Button, TextLink } from "@/components/ui";
import { currentUser } from "@/lib/auth/session";
import { isAdmin } from "@/lib/auth/guards";

export async function adminAccess(title: string) {
  const user = await currentUser();
  if (user && isAdmin(user)) return { admin: user };
  const lede = user ? "This page is limited to admin accounts." : "Sign in with an admin account.";
  return {
    denied: (
      <PageShell as="article" className="page-top [padding-top:var(--page-top)]" title={title} lede={lede}>
        {!user && <p className="flex flex-wrap gap-3 mt-6"><Button variant="primary" href="/sign-in">Sign in</Button></p>}
      </PageShell>
    ),
  };
}

export function AdminPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="wrap">
      <p><TextLink href="/admin">Admin</TextLink></p>
      <h1>{title}</h1>
      {children}
    </article>
  );
}
