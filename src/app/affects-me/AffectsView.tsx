import { AffectsClient } from "@/components/tv/client/affects/AffectsClient";
import { buildAffectsActions, notesCheckedOn } from "@/lib/affects/laws";

export function AffectsView() {
  return <AffectsClient actions={buildAffectsActions()} checkedOn={notesCheckedOn()} />;
}
