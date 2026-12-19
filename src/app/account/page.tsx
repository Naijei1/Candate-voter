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
        <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">Follow a candidate, a race, or a state. What you follow is listed here.</p>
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

const wrapperClasses = "wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] page-root page-top [padding-top:var(--page-top)]";

const headingClasses = "t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold";
