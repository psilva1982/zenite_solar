import { describeSelection } from "./period-label";

const limits = { today: "2026-12-29", firstYear: "2024" };

test("the current periods end today", () => {
  expect(describeSelection({ period: "month", date: "2026-12" }, limits)).toEqual({
    title: "Dezembro de 2026",
    range: "1 a 29 dez",
    previousLabel: "Mês anterior",
    nextLabel: "Próximo mês",
  });
  expect(describeSelection({ period: "year", date: "2026" }, limits)).toEqual({
    title: "2026",
    range: "jan a dez",
    previousLabel: "Ano anterior",
    nextLabel: "Próximo ano",
  });
  expect(describeSelection({ period: "year", date: "2026" }, { ...limits, today: "2026-03-05" }).range).toBe("jan a mar");
  expect(describeSelection({ period: "month", date: "2026-12" }, { ...limits, today: "2026-12-01" }).range).toBe("1 dez");
});

test("past periods are whole", () => {
  expect(describeSelection({ period: "month", date: "2026-02" }, limits)).toMatchObject({ title: "Fevereiro de 2026", range: "1 a 28 fev" });
  expect(describeSelection({ period: "year", date: "2025" }, limits)).toMatchObject({ title: "2025", range: "jan a dez" });
});

test("a day", () => {
  expect(describeSelection({ period: "day", date: "2026-12-29" }, limits)).toMatchObject({
    title: "29 de dezembro de 2026",
    range: "Hoje",
    previousLabel: "Dia anterior",
    nextLabel: "Próximo dia",
  });
  expect(describeSelection({ period: "day", date: "2026-12-14" }, limits).range).toBeNull();
});

test("the total goes from the first generation until today", () => {
  const total = { period: "total", date: null } as const;
  expect(describeSelection(total, limits)).toMatchObject({ title: "Desde a instalação", range: "2024 a 2026" });
  expect(describeSelection(total, { ...limits, firstYear: "2026" }).range).toBe("2026");
  expect(describeSelection(total, { ...limits, firstYear: null }).range).toBeNull();
});
