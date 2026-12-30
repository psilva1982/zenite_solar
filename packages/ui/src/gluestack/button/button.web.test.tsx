import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Button, ButtonText } from ".";

test("calls onPress once", async () => {
  const onPress = jest.fn();
  render(
    <Button onPress={onPress}>
      <ButtonText>Entrar</ButtonText>
    </Button>,
  );

  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

  expect(onPress).toHaveBeenCalledTimes(1);
});

test("does nothing while disabled", async () => {
  const onPress = jest.fn();
  render(
    <Button onPress={onPress} isDisabled>
      <ButtonText>Entrar</ButtonText>
    </Button>,
  );

  const button = screen.getByRole("button", { name: "Entrar" });
  // The browser already ignores the pointer on it. The test clicks anyway, as a script would.
  await userEvent.setup({ pointerEventsCheck: 0 }).click(button);

  expect(button.hasAttribute("disabled") || button.getAttribute("aria-disabled") === "true").toBe(true);
  expect(onPress).not.toHaveBeenCalled();
});
