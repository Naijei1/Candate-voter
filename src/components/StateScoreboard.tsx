import React from "react";
import { houseBoardLine, senateBoardLine } from "@/lib/copy";
import type { StateScoreboard as Scoreboard } from "@/lib/landing";

export function StateScoreboard({
  board,
  senatePeople,
}: {
  board: Scoreboard;
  senatePeople: number | null;
}) {
  return (
    <div data-testid="state-scoreboard" className="state-board">
      {senatePeople == null ? null : <p>{senateBoardLine(senatePeople)}</p>}
      <p>{houseBoardLine(board.districtsWithFilings, board.districtsTotal)}</p>
    </div>
  );
}
