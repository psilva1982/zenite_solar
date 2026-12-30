import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { DataTable } from "./data-table";

test("is a table, whose rows open with a click anywhere", async () => {
  const onSelect = jest.fn();
  render(
    <DataTable
      label="Últimos dias"
      columns={["Dia", "Geração"]}
      rows={[{ label: "Hoje, 29 dez", cells: ["18,6 kWh"], target: "2026-12-29" }]}
      onSelect={onSelect}
    />,
  );

  expect(screen.getByRole("table", { name: "Últimos dias" })).toBeTruthy();
  expect(screen.getAllByRole("columnheader").map(({ textContent }) => textContent)).toEqual(["Dia", "Geração"]);
  expect(screen.getByRole("rowheader").textContent).toBe("Hoje, 29 dez");
  await userEvent.click(screen.getByRole("cell", { name: "18,6 kWh" }));
  expect(onSelect).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole("button", { name: "Hoje, 29 dez" }));
  expect(onSelect).toHaveBeenCalledTimes(2);
});
