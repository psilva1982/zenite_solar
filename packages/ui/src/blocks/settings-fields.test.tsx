import { render, screen, userEvent } from "@testing-library/react-native";

import { IntervalPicker } from "./interval-picker";
import { TariffField } from "./tariff-field";

const LABEL = "Tarifa de energia (R$/kWh)";

describe("TariffField", () => {
  test("saves on leaving the field, only when the text changed", async () => {
    const onSave = jest.fn();
    await render(<TariffField value="0,95" onSave={onSave} status="idle" errorText={null} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(LABEL), "");
    expect(onSave).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(LABEL));
    onSave.mockClear();
    await user.type(screen.getByLabelText(LABEL), "1,10");
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith("1,10");
  });

  test("follows the saved value", async () => {
    await render(<TariffField value="0,95" onSave={jest.fn()} status="idle" errorText={null} />);
    await screen.rerender(<TariffField value="1,10" onSave={jest.fn()} status="saved" errorText={null} />);

    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue("1,10");
  });

  test("announces the result", async () => {
    await render(<TariffField value="0,95" onSave={jest.fn()} status="saved" errorText={null} />);
    expect(screen.getByText("Salvo").parent).toHaveProp("aria-live", "polite");

    await screen.rerender(<TariffField value="0,95" onSave={jest.fn()} status="error" errorText="Use um número como 0,95." />);
    expect(screen.getByText("Use um número como 0,95.").parent).toHaveProp("aria-live", "polite");
    expect(screen.queryByText("Salvo")).toBeNull();
  });
});

test("IntervalPicker marks the current option", async () => {
  const onChange = jest.fn();
  await render(<IntervalPicker value={5} onChange={onChange} />);

  expect(screen.getByLabelText("Intervalo de atualização")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "5 min" })).toBeSelected();
  expect(screen.getByRole("button", { name: "10 min" })).not.toBeSelected();
  await userEvent.press(screen.getByRole("button", { name: "15 min" }));
  expect(onChange).toHaveBeenCalledWith(15);
});

test("choosing the current option again does nothing", async () => {
  const onChange = jest.fn();
  await render(<IntervalPicker value={5} onChange={onChange} />);

  await userEvent.press(screen.getByRole("button", { name: "5 min" }));

  expect(onChange).not.toHaveBeenCalled();
});

test("without something to say, a message takes no room", async () => {
  await render(<TariffField value="0,95" onSave={jest.fn()} status="idle" errorText={null} />);
  expect(screen.queryByText("")).toBeNull();
});
