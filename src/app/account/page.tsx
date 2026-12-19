import { PageShell } from "@/components/layout"; import { Button } from "@/components/ui"; import { buildMetadata, Follow } from "@/lib/model";
import { AccountPanel } from "@/components/auth"; import { listFollows } from "@/lib/store"; import { currentUser } from "@/lib/auth"; import { readCandidate, readRace } from "@/lib/store";
import { kyPerson } from "@/lib/view";   import { enabledStates } from "@/lib/model";

const states = Object.fromEntries(enabledStates().map(({ code, name }) => [code, name]));
export const metadata = buildMetadata("My watchlist", "/account");
export const dynamic = "force-dynamic";
export default async function AccountPage() { const user = await currentUser(); if (!user) { return (<PageShell as="article" title="My watchlist"> <p className="lede">Follow a candidate, a race, or a state. What you follow is listed here.</p>
        <p className="flex flex-wrap gap-3 mt-6"><Button variant="primary" href="/sign-in">Sign in</Button></p> <p className="muted">{installHint}</p></PageShell>); } let follows: Array<Follow & { label: string }> = [];
  let loadError = false; try { const items = await listFollows(user.sub); follows = await Promise.all(items.map(async (item) => ({ ...item, label: await followLabel(item) })));
    } catch (error) { console.error("account load failed:", error instanceof Error ? error.name : "Error"); loadError = true; }
  return (<PageShell as="article" title="My watchlist"><AccountPanel states={states} email={user.email} follows={follows} loadError={loadError} /><p>{installHint}</p></PageShell>); }
const installHint = "Add THE VOTE to your Home Screen from your browser's share or menu.";
async function followLabel(follow: Follow): Promise<string> { if (follow.targetType === "race") return (await readRace(follow.targetId).catch(() => null))?.title ?? "Race"; if (follow.targetType === "candidate") { const ballot = kyPerson(follow.targetId); if (ballot) return ballot.person.name;
    return (await readCandidate(follow.targetId).catch(() => null))?.displayName ?? "Candidate"; } return follow.targetType === "jurisdiction" ? states[follow.targetId.toUpperCase()] ?? "Follow" : "Follow"; }
