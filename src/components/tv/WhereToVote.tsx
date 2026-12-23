import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui";
import { ELECTION_OFFICE_SOURCE, WHERE_TO_VOTE, type StateConfig } from "@/lib/model";

const national = {
  href: ELECTION_OFFICE_SOURCE.href,
  label: `Find your state election office, ${ELECTION_OFFICE_SOURCE.name}`,
};

type Props = { state?: Pick<StateConfig, "voterInfo">; className?: string };

export function WhereToVote({ state, className = "ui-btn ui-btn--secondary ui-btn--md" }: Props) {
  const info = state?.voterInfo ?? national;
  return (
    <ExtLink className={className} href={info.href} label={info.label} icon>
      <Icon name="pin" size="sm" />
      {WHERE_TO_VOTE}
    </ExtLink>
  );
}
