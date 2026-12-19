import { Button } from "@/components/ui";
import { buildMetadata } from "@/lib/seo";
import { AccountPanel } from "@/components/site/AccountPanel";
import { alertsTopic } from "@/lib/alerts/sns";
import { getEmailSubscription } from "@/lib/alerts/subscriptions";
import { readCandidate, readRace } from "@/lib/data/read";
import { kyPerson } from "@/lib/site/ky-ballot";
import { Follow } from "@/lib/users/follows";
import { currentUser } from "@/lib/auth/session";
import { enabledStates } from "@/lib/states";
import { listFollows } from "@/lib/users/store";

const states = Object.fromEntries(enabledStates().map(({ code, name }) => [code, name]));

export const metadata = buildMetadata("My watchlist", "/account");
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await currentUser();
  if (!user) {
    return (
      <article className={wrapperClasses}>
        <h1 className={headingClasses}>My watchlist</h1>
        <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">Follow a candidate, a race, or a state. What you follow is listed here.</p>
        <p className="flex flex-wrap gap-[12px] mt-[24px]">
          <Button variant="primary" href="/sign-in">
            Sign in
          </Button>
        </p>
        <p className="muted text-(--ink-2)">{installHint}</p>
      </article>
    );
  }

  const topic = alertsTopic();
  let follows: Array<Follow & { label: string }> = [];
  let emailEnabled: boolean | null = null;
  let loadError = false;
  try {
    const [items, subscription] = await Promise.all([listFollows(user.sub), topic ? getEmailSubscription(user.sub) : null]);
    follows = await Promise.all(items.map(async (item) => ({ ...item, label: await followLabel(item) })));
    if (topic && (user.emailVerified || subscription)) emailEnabled = Boolean(subscription?.startsWith(`${topic}:`));
  } catch (error) {
    console.error("account load failed:", error instanceof Error ? error.name : "Error");
    loadError = true;
  }

  return (
    <article className={wrapperClasses}>
      <h1 className={headingClasses}>My watchlist</h1>
      <AccountPanel states={states} email={user.email} follows={follows} loadError={loadError} emailEnabled={emailEnabled} />
      <p>{installHint}</p>
    </article>
  );
}

const installHint = "Add THE VOTE to your Home Screen from your browser's share or menu.";

async function followLabel(follow: Follow): Promise<string> {
  if (follow.targetType === "race") return (await readRace(follow.targetId).catch(() => null))?.title ?? "Race";
  if (follow.targetType === "candidate") {
    const ballot = kyPerson(follow.targetId);
    if (ballot) return ballot.person.name;
    return (await readCandidate(follow.targetId).catch(() => null))?.displayName ?? "Candidate";
  }
  return follow.targetType === "jurisdiction" ? states[follow.targetId.toUpperCase()] ?? "Follow" : "Follow";
}

const wrapperClasses = [
  "wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto]",
  "[max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]",
  "[&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0",
  "page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap",
  "[@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]",
  "page-top [padding-top:var(--page-top)]",
].join(" ");

const headingClasses = [
  "t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px]",
  "[@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px]",
  "[@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text)",
  "[font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45]",
  "[&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text)",
  "[&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)",
].join(" ");
