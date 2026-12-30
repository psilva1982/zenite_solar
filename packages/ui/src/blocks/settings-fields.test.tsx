import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { DeviceEventEmitter, Keyboard } from "react-native";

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

  test("going back to the saved value also clears an error", async () => {
    const onSave = jest.fn();
    await render(<TariffField value="0,95" onSave={onSave} status="error" errorText="Digite um valor como 0,95." />);

    const field = screen.getByLabelText(LABEL);
    await fireEvent.changeText(field, "abc");
    await fireEvent.changeText(field, "0,95");
    await fireEvent(field, "blur");

    expect(onSave).toHaveBeenLastCalledWith("0,95");
  });

  test("closing the keyboard leaves the field, because Android keeps it focused", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    await render(<TariffField value="0,95" onSave={jest.fn()} status="idle" errorText={null} />);

    await act(async () => void DeviceEventEmitter.emit("keyboardDidHide"));

    expect(dismiss).toHaveBeenCalled();
  });

  test("the result of the last save goes away while another value is typed", async () => {
    await render(<TariffField value="0,95" onSave={jest.fn()} status="saved" errorText={null} />);
    const field = screen.getByLabelText(LABEL);

    await fireEvent.changeText(field, "1,1");
    expect(screen.queryByText("Salvo")).toBeNull();

    await fireEvent(field, "blur");
    expect(screen.getByText("Salvo")).toBeOnTheScreen();
  });

  test("follows the saved value", async () => {
    await render(<TariffField value="0,95" onSave={jest.fn()} status="idle" errorText={null} />);
    await screen.rerender(<TariffField value="1,10" onSave={jest.fn()} status="saved" errorText={null} />);

    expect(screen.getByLabelText(LABEL)).toHaveDisplayValue("1,10");
  });

  /** Between the message and its region there is only the piece that moves. */
  const regionOf = (message: string) => screen.getByText(message).parent?.parent;

  test("announces the result", async () => {
    await render(<TariffField value="0,95" onSave={jest.fn()} status="saved" errorText={null} />);
    expect(regionOf("Salvo")).toHaveProp("aria-live", "polite");

    await screen.rerender(<TariffField value="0,95" onSave={jest.fn()} status="error" errorText="Use um número como 0,95." />);
    expect(regionOf("Use um número como 0,95.")).toHaveProp("aria-live", "polite");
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
