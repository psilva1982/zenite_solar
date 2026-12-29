import type { Overview } from "@zenite/api-client";

import { errorText, type AppError } from "../errors/app-error";
import { formatDuration } from "../formats/numbers";
import { formatMoment, readPlantTime } from "../formats/plant-time";

import { isTooOld } from "./answer-age";

export type SituationKind =
  | "server_unreachable"
  | "server_error"
  | "solarman_unavailable"
  | "quota_exhausted"
  | "updating"
  | "no_data"
  | "resting"
  | "generating";

export interface StatusView {
  title: string;
  /** Title in the side menu of the web app. */
  panelTitle: string;
  detail: string | null;
  tone: "ok" | "danger" | "idle";
  /** The plant generates now, and the numbers are of now. */
  isLive: boolean;
}

export interface Situation {
  kind: SituationKind;
  status: StatusView;
  notice: string | null;
  /** True when the numbers are not of now. Comes with a notice, except while the new ones are on their way. */
  outdated: boolean;
}

const LAST_NUMBERS = "Estes são os últimos números recebidos.";

const failures = {
  server_unreachable: { title: "Servidor fora do ar", notice: `Não consegui falar com o servidor. ${LAST_NUMBERS}` },
  server_error: { title: "Servidor com erro", notice: `O servidor respondeu com erro. ${LAST_NUMBERS}` },
  solarman_unavailable: { title: "Solarman sem resposta", notice: `A Solarman não respondeu. ${LAST_NUMBERS}` },
  quota_exhausted: {
    title: "Limite diário atingido",
    notice: "O limite diário de chamadas acabou. Os números voltam a mudar mais tarde.",
  },
};

type FailureKind = keyof typeof failures;

interface SituationInput {
  overview: Overview;
  /** Error of the latest attempt to update the overview. */
  error: AppError | null;
  /** When the overview arrived, in milliseconds. */
  answeredAt: number;
  now: Date;
}

/** Says what is going on with the plant. The first case that applies wins, so that nobody is blamed for another's failure. */
export function describeSituation({ overview, error, answeredAt, now }: SituationInput): Situation {
  const { measuredAt, stale, staleReason } = overview.power.freshness;

  if (error) {
    const kind = failureOf(error);
    return outdated(kind, {
      ...failures[kind],
      notice: error.code === "outdated_app" ? errorText(error) : failures[kind].notice,
      detail: readingDetail(measuredAt, now),
    });
  }
  if (isTooOld(answeredAt, now)) {
    const title = "Atualizando";
    const status = { title, panelTitle: title, detail: readingDetail(measuredAt, now), tone: "idle", isLive: false } as const;
    return { kind: "updating", status, notice: null, outdated: true };
  }
  if (stale) {
    const kind = staleReason ?? "solarman_unavailable";
    return outdated(kind, { ...failures[kind], detail: readingDetail(measuredAt, now) });
  }

  switch (overview.status) {
    case "no_data":
      return outdated("no_data", { ...describeSilence(measuredAt, now), detail: null });
    case "resting":
      return upToDate("resting", {
        title: "Em repouso",
        panelTitle: "Em repouso",
        detail: measuredAt && `última leitura ${formatMoment(measuredAt, now)}`,
        tone: "idle",
        isLive: false,
      });
    case "generating":
      return upToDate("generating", {
        title: "Online",
        panelTitle: "Coletor online",
        detail: measuredAt && `atualizado ${formatAge(measuredAt, now)}`,
        tone: "ok",
        isLive: true,
      });
  }
}

/** "há 3 min", or "agora". */
export function formatAge(instant: string, now: Date): string {
  const age = now.getTime() - readPlantTime(instant).epochMs;
  return age < 60_000 ? "agora" : `há ${formatDuration(age)}`;
}

function failureOf({ code }: AppError): FailureKind {
  return code in failures ? (code as FailureKind) : "server_error";
}

function readingDetail(measuredAt: string | null, now: Date): string {
  return measuredAt ? `leitura de ${formatMoment(measuredAt, now)}` : "sem leitura";
}

function describeSilence(measuredAt: string | null, now: Date): { title: string; notice: string } {
  if (!measuredAt) {
    return { title: "Sem dados do coletor", notice: "O coletor não envia dados. Confira o Wi-Fi de casa." };
  }
  return {
    title: `Sem dados ${formatAge(measuredAt, now)}`,
    notice: `O coletor não envia dados desde ${formatMoment(measuredAt, now)}. Confira o Wi-Fi de casa.`,
  };
}

function outdated(kind: SituationKind, view: { title: string; notice: string; detail: string | null }): Situation {
  const { title, notice, detail } = view;
  return { kind, status: { title, panelTitle: title, detail, tone: "danger", isLive: false }, notice, outdated: true };
}

function upToDate(kind: SituationKind, status: StatusView): Situation {
  return { kind, status, notice: null, outdated: false };
}
