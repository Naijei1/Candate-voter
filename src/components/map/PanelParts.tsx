import { Button, Icon, NavigationLink, Portrait, cx } from "@/components/ui";
import { initials } from "@/lib/client";

export type PanelPerson = {
  id: string; name: string; partyTag: string;
  party?: string; photo?: string | null; office?: string; href?: string;
};

export function PanelPeople({ people, label, columns }: {
  people: readonly PanelPerson[]; label: string; columns?: boolean;
}) {
  return (
    <ul className={cx("pp-list", columns && "pp-cols")} role="list" aria-label={label}>
      {people.map((person) => {
        const body = <>
          <span className="pp-ph" aria-hidden="true">
            {person.photo ? <Portrait src={person.photo} alt="" width={40} /> : initials(person.name)}
          </span>
          <span className="pp-b">
            {person.office && <span className="pp-sub">{person.office}</span>}
            <b>{person.name}</b>
            <span className={cx("pt pp-sub", person.party)}>{person.partyTag}</span>
          </span>
        </>;
        return (
          <li key={person.id}>
            {person.href
              ? <NavigationLink data-block className="pp" href={person.href}>{body}<Icon name="right" size="sm" /></NavigationLink>
              : <div className="pp pp-static">{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}

export function RaceBlock({ title, note, href, cta, people, empty }: {
  title: string; note?: string | null; href?: string | null;
  cta: string; people: readonly PanelPerson[]; empty: string;
}) {
  return (
    <div className="space-y-3">
      <h3>{title}</h3>
      {note && <p className="muted">{note}</p>}
      {href && <Button variant="primary" fullWidth href={href} trailingIcon="arrow">{cta}</Button>}
      {people.length ? <PanelPeople people={people} label={"Candidates for " + title} /> : <p>{empty}</p>}
    </div>
  );
}

export function PanelExit({ href, name }: { href: string; name: string }) {
  return (
    <div className="panel-exit">
      <Button variant="secondary" fullWidth href={href} trailingIcon="arrow">Open full {name} page</Button>
    </div>
  );
}
