import { render, screen, userEvent } from "@testing-library/react-native";

import { Button, ButtonText } from ".";

test("calls onPress once", async () => {
  const onPress = jest.fn();
  await render(
    <Button onPress={onPress}>
      <ButtonText>Entrar</ButtonText>
    </Button>,
  );

  await userEvent.setup().press(screen.getByRole("button", { name: "Entrar" }));

  expect(onPress).toHaveBeenCalledTimes(1);
});

test("does nothing while disabled", async () => {
  const onPress = jest.fn();
  await render(
    <Button onPress={onPress} isDisabled>
      <ButtonText>Entrar</ButtonText>
    </Button>,
  );

  const button = screen.getByRole("button", { name: "Entrar" });
  await userEvent.setup().press(button);

  expect(button).toBeDisabled();
  expect(onPress).not.toHaveBeenCalled();
});
