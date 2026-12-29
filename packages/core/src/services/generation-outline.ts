import type { GenerationView } from "./generation-view";

/** The shape of a view, for the wait of the next one. Nothing in it can be read or opened. */
export function outlineOf({ chart, summary, table }: GenerationView): GenerationView {
  return {
    subtitle: "",
    total: { value: "", unit: "" },
    totalCaption: "",
    panelTotalCaption: "",
    chart: outlineOfChart(chart),
    summary: { title: "", rows: summary.rows.map((row) => ({ ...row, label: "", value: "" })) },
    table: table && {
      title: "",
      columns: table.columns.map(() => ""),
      rows: table.rows.map(({ cells }) => ({ label: "", cells: cells.map(() => ""), target: null })),
    },
    counterNote: null,
    staleNote: null,
  };
}

function outlineOfChart(chart: GenerationView["chart"]): GenerationView["chart"] {
  switch (chart.kind) {
    case "bars":
      return {
        kind: "bars",
        bars: chart.bars.map(({ ratio, tone }) => ({
          id: "",
          ratio: ratio === null ? null : 0,
          tone,
          tag: "",
          description: "",
          target: null,
        })),
        ticks: chart.ticks.map(({ index }) => ({ index, label: "" })),
        legend: chart.legend.map(({ tone }) => ({ tone, label: "" })),
        description: "",
      };
    case "curve":
      return { kind: "curve", curve: { day: "", segments: [], last: null, ticks: [], description: "", isEmpty: true } };
    case "empty":
      return chart;
  }
}
