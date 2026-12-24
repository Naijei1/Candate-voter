import { Icon, NavigationLink as Link } from "@/components/ui";
import { statePath, type StateConfig } from "@/lib/model";

export type ExploreNeighbor = { href: string; label: string } | null;

const TILES = [
  { href: (state: StateConfig) => statePath(state), title: (state: StateConfig) => `${state.name} overview`, detail: "Members of Congress, local offices and news" },
  { href: (state: StateConfig) => `${statePath(state)}#races`, title: (state: StateConfig) => `All ${state.name} races`, detail: "Every Senate and House race in the state" },
  { href: () => "/finance", title: () => "Campaign money", detail: "Top Senate and House fundraisers" },
  { href: () => "/compare", title: () => "Compare candidates", detail: "Kentucky side by side, plus races in every state" },
] as const;

export function ExploreLinks({ state, prev, next }: { state: StateConfig; prev?: ExploreNeighbor; next?: ExploreNeighbor }) {
  return (
    <section className="mt-8" aria-labelledby="h-explore">
      <h2 id="h-explore" className="sec-t">Keep exploring</h2>
      <ul className="explore" role="list">
        {TILES.map((tile) => (
          <li key={tile.title(state)}>
            <Link data-block href={tile.href(state)}>
              <b>{tile.title(state)}</b>
              <span className="muted">{tile.detail}</span>
            </Link>
          </li>
        ))}
      </ul>
      {prev || next ? (
        <nav className="race-step mt-4" aria-label="Nearby districts">
          {prev ? <Link data-block className="act" href={prev.href}><Icon name="left" size="sm" /><span>Previous {prev.label}</span></Link> : <span />}
          {next ? <Link data-block className="act act--next" href={next.href}><span>Next {next.label}</span><Icon name="right" size="sm" /></Link> : <span />}
        </nav>
      ) : null}
    </section>
  );
}
