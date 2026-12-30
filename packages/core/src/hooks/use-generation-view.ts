import { useState } from "react";

import type { Generation } from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { isKept } from "../services/answer-age";
import { outlineOf } from "../services/generation-outline";
import { buildGenerationView, type GenerationView } from "../services/generation-view";
import type { PeriodSelection } from "../services/period-selection";
import { idOf, sideOf, type PeriodTurn } from "../services/period-turn";

import { useGeneration } from "./use-generation";
import { useNow } from "./use-now";

interface GenerationViewInput {
  /** What the person sees chosen. */
  selection: PeriodSelection;
  /** What must be read, when it is not what is chosen yet. */
  settled?: PeriodSelection;
  tariffPerKwh: number | null;
}

export interface GenerationViewState {
  /** Null until the data of the chosen period arrives. The one of another period never takes its place. */
  view: GenerationView | null;
  /** The shape of the period seen before, without its values, while the chosen one is on its way. */
  outline: GenerationView | null;
  turn: PeriodTurn;
  /** Only without a view. */
  error: AppError | null;
  isLoading: boolean;
}

export function useGenerationView({ selection, settled = selection, tariffPerKwh }: GenerationViewInput): GenerationViewState {
  const now = useNow();
  const turn = usePeriodTurn(selection);
  // One asks for the data, and the other only shows what is in memory, without waiting for the arrows to stop.
  const { error: settledError } = useGeneration(settled);
  const { data, error, dataUpdatedAt } = useGeneration(selection, { isReadOnly: true });
  const latest = useLatest(data);

  const build = (generation: Generation, of: PeriodSelection) =>
    buildGenerationView({ generation, selection: of, tariffPerKwh, isKept: isKept({ dataUpdatedAt, error }, now), now });

  const view = data ? build(data, selection) : null;
  const failure = !view && idOf(selection) === idOf(settled) ? settledError : null;
  const outline = latest && !view && !failure ? outlineOf(build(latest, selectionOf(latest))) : null;

  return { view, outline, turn, error: failure, isLoading: !view && !failure };
}

/** The latest data is of another period, so its shape comes from its own dates. */
function selectionOf({ period, date }: Generation): PeriodSelection {
  return { period, date: period === "total" ? null : date };
}

/** The data shown before, while there is none. The one of the query does not come back after a failure. */
function useLatest(data: Generation | undefined): Generation | undefined {
  const [latest, setLatest] = useState(data);
  if (data && data !== latest) setLatest(data);
  return data ?? latest;
}

function usePeriodTurn(selection: PeriodSelection): PeriodTurn {
  const [latest, setLatest] = useState<{ selection: PeriodSelection; turn: PeriodTurn }>(() => ({
    selection,
    turn: { id: idOf(selection), side: "right" },
  }));
  const id = idOf(selection);
  if (latest.turn.id === id) return latest.turn;

  const turn: PeriodTurn = { id, side: sideOf(latest.selection, selection) };
  setLatest({ selection, turn });
  return turn;
}
