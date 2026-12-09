import Link from "next/link";

export function AdminDenied({ title, signedIn }: { title: string; signedIn: boolean }) {
  return (
    <article className="wrap page-root page-top">
      <h1 className="t-h1 pt">{title}</h1>
      <p className="lede">{signedIn ? "This page is limited to admin accounts." : "Sign in with an admin account."}</p>
      {signedIn ? null : (
        <p className="acct-actions">
          <Link className="btn btn-navy" href="/sign-in">
            Sign in
          </Link>
        </p>
      )}
    </article>
  );
}
