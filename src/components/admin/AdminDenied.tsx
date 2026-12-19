import { Button } from "@/components/ui";

export function AdminDenied({ title, signedIn }: { title: string; signedIn: boolean }) {
  return (
    <article className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] page-root page-top [padding-top:var(--page-top)]">
      <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold">{title}</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">{signedIn ? "This page is limited to admin accounts." : "Sign in with an admin account."}</p>
      {signedIn ? null : (
        <p className="flex flex-wrap gap-[12px] mt-[24px]">
          <Button variant="primary" href="/sign-in">
            Sign in
          </Button>
        </p>
      )}
    </article>
  );
}
