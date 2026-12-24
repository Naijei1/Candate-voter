import { NavigationLink as Link, PartyTag } from "@/components/ui";
import { PersonPortrait } from "@/components/tv/PersonPortrait";
import { CYCLE, partyInfo, shortMoney } from "@/lib/model";
import type { FederalRace } from "@/lib/view";

type Filer = FederalRace["candidates"][number];

export function askAboutHref(state: string, name: string, title: string): string {
  const params = new URLSearchParams({ state, q: `Who is ${name}, who filed to run for ${title}?` });
  return `/ask?${params.toString()}`;
}

export function FilerCard({ person, state, title, raised, officeholder }: { person: Filer; state: string; title: string; raised: number | null; officeholder: boolean }) {
  return (
    <li className="frame filer">
      <PersonPortrait name={person.name} photo={person.photo} width={64} height={80} />
      <div className="filer-b">
        <p className="filer-n">{person.name}</p>
        <p className="flex flex-wrap items-center gap-2">
          <PartyTag party={partyInfo(person.party)} size="sm" />
          {person.writeIn ? <span className="sm">Write-in</span> : null}
          {officeholder ? <span className="ui-badge">Current officeholder</span> : null}
        </p>
        {raised != null ? <p className="muted">Raised for {CYCLE}: {shortMoney(raised)}</p> : null}
        <Link className="text-link" href={askAboutHref(state, person.name, title)} rel="nofollow">Ask about {person.name}</Link>
      </div>
    </li>
  );
}
