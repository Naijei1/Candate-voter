import { SourceText } from "@/components/tv/SourceText";
import { WHERE_TO_VOTE, type StateConfig } from "@/lib/model";

export function WhereToVote({ state, className }: { state: Pick<StateConfig, "voterInfo">; className?: string }) {
  return (
    <p className={className}>
      {WHERE_TO_VOTE}: <SourceText href={state.voterInfo.href}>{state.voterInfo.label}</SourceText>
    </p>
  );
}
