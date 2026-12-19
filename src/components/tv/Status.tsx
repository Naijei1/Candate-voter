import { buttonClass } from "@/components/ui/Button";
import { stateConfig } from "@/lib/states";
import { electionStatus } from "@/lib/tv/election";
import { WHERE_TO_VOTE } from "@/lib/tv/nav";
import { RESULTS_VISIBLE, winnerName } from "@/lib/tv/results-gate";
import { ExtLink } from "./ExtLink";
import { Icon } from "@/components/ui/Icon";

export function WhereToVote({ className = buttonClass({className:"wtv"}) }: { className?: string }) {
  const info = stateConfig().voterInfo;
  return (
    <ExtLink className={className} href={info.href} label={info.label} icon><Icon name="pin" size="sm" />{WHERE_TO_VOTE}</ExtLink>
  );
}

export function ElectionStatus({ raceId, where = false }: { raceId?: string; where?: boolean }) {
  const state = stateConfig();
  const status = electionStatus(state);
  const winner = raceId ? winnerName(raceId) : null;
  return (
    <div className="estat grid gap-[4px] [padding:14px_16px] [border-left:4px_solid_var(--navy)] [background:var(--surface)] rounded-[12px] [margin:12px_0] [border-left-color:var(--accent-t)] [&_p]:m-0 [&_p]:text-[16px] [&_p]:leading-[1.45] [@media(min-width:761px)]:[&_p]:text-[16px] [border:1px_solid_var(--line)] [border-color:var(--line)] max-w-[none] [&_p]:max-w-[none]">
      <p>
        <b>{status.text}</b>
        {winner ? ` Won: ${winner}.` : status.over && RESULTS_VISIBLE && !raceId ? " Winners are marked “Won.”" : null}
      </p>
      <p className="estat-l [&:empty]:hidden [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:gap-[6px] flex flex-wrap [gap:4px_20px]">
        {status.over ? (
          <ExtLink href={state.results.official.href} icon>See official results</ExtLink>
        ) : null}
        {where ? <WhereToVote /> : null}
      </p>
    </div>
  );
}

export function ElectionNote({ raceId }: { raceId?: string }) {
  const state = stateConfig();
  const status = electionStatus(state);
  if (!status.over) return <ElectionStatus raceId={raceId} />;
  const winner = raceId ? winnerName(raceId) : null;
  return (
    <p className="enote [margin:12px_0_0] [padding:10px_14px] [border-left:4px_solid_var(--navy)] [background:var(--surface)] rounded-[12px] text-[16px] leading-[1.5] [border-left-color:#ABB4BE] [&_a]:whitespace-nowrap [&_a_.ic]:ml-[4px] [&_a_.ic]:[vertical-align:-2px] [border:1px_solid_var(--line)] [border-color:var(--line)] max-w-[none]">
      <b>Election over.</b> {winner ? `Won: ${winner}.` : RESULTS_VISIBLE ? "Winners marked Won." : null}{" "}
      <ExtLink href={state.results.official.href} icon>See official results</ExtLink>
    </p>
  );
}
