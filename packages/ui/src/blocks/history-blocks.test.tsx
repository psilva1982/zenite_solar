import { render, screen, userEvent } from "@testing-library/react-native";

import { DataTable } from "./data-table";
import { PeriodNavigator } from "./period-navigator";
import { PeriodPicker } from "./period-picker";
import { SummaryList } from "./summary-list";

test("PeriodPicker", async () => {
  const onChange = jest.fn();
  await render(<PeriodPicker value="month" onChange={onChange} />);

  expect(screen.getAllByRole("button")).toHaveLength(4);
  expect(screen.getByRole("button", { name: "Mês" })).toBeSelected();
  await userEvent.press(screen.getByRole("button", { name: "Ano" }));
  expect(onChange).toHaveBeenCalledWith("year");
});

test("PeriodNavigator stops where there is nothing more", async () => {
  const onShift = jest.fn();
  await render(
    <PeriodNavigator
      title="Dezembro de 2026"
      range="1 a 29 dez"
      previousLabel="Mês anterior"
      nextLabel="Próximo mês"
      canGoBack
      canGoForward={false}
      onShift={onShift}
    />,
  );

  expect(screen.getByText("Dezembro de 2026")).toBeOnTheScreen();
  expect(screen.getByText("1 a 29 dez")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Próximo mês" })).toBeDisabled();
  await userEvent.press(screen.getByRole("button", { name: "Próximo mês" }));
  expect(onShift).not.toHaveBeenCalled();
  await userEvent.press(screen.getByRole("button", { name: "Mês anterior" }));
  expect(onShift).toHaveBeenCalledWith(-1);
});

test("SummaryList", async () => {
  await render(
    <SummaryList
      label="Resumo do mês"
      showTitle
      rows={[
        { label: "Média por dia", value: "17,7 kWh" },
        { label: "Economia estimada", value: "R$ 486", accent: true },
      ]}
    />,
  );

  for (const text of ["Resumo do mês", "Média por dia", "17,7 kWh", "R$ 486"]) expect(screen.getByText(text)).toBeOnTheScreen();
});

describe("DataTable", () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({
    label: `dia ${index + 1}`,
    cells: [`${index + 1} kWh`, "+1%"],
    target: index === 1 ? null : `target ${index + 1}`,
  }));
  const table = (onSelect: (target: string) => void) => (
    <DataTable label="Últimos dias" columns={["Dia", "Geração", "Em relação à média"]} rows={rows} onSelect={onSelect} />
  );

  test("shows the first rows, and then all of them", async () => {
    await render(table(jest.fn()));
    expect(screen.getByText("Em relação à média")).toBeOnTheScreen();
    expect(screen.getByText("dia 5")).toBeOnTheScreen();
    expect(screen.queryByText("dia 6")).toBeNull();

    await userEvent.press(screen.getByRole("button", { name: "Ver todos" }));

    expect(screen.getByText("dia 7")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Ver todos" })).toBeNull();
  });

  test("a row opens its period, once per press", async () => {
    const onSelect = jest.fn();
    await render(table(onSelect));

    await userEvent.press(screen.getByRole("button", { name: "dia 1" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("target 1");
    expect(screen.queryByRole("button", { name: "dia 2" })).toBeNull();
  });
});

describe("the wait of another period", () => {
  const rows = [1, 2].map(() => ({ label: "", value: "", cells: ["", ""], target: null }));
  let errors: jest.SpyInstance;
  beforeEach(() => {
    errors = jest.spyOn(console, "error");
  });
  afterEach(() => errors.mockRestore());

  test("the summary has empty lines, and no title", async () => {
    await render(<SummaryList label="" showTitle isWaiting rows={rows} />);

    expect(screen.queryByText(/\S/)).toBeNull();
    expect(errors).not.toHaveBeenCalled();
  });

  test("the table has empty lines, and nothing to press", async () => {
    await render(<DataTable label="" columns={["", "", ""]} rows={rows} initialRows={1} isWaiting onSelect={jest.fn()} />);

    expect(screen.queryByText(/\S/)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(errors).not.toHaveBeenCalled();
  });
});
