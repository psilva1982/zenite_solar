import { render, screen, userEvent } from "@testing-library/react-native";

import { IconButton } from "./icon-button";

test("an icon has a name", async () => {
  const onPress = jest.fn();
  await render(<IconButton icon="bell" label="Alertas" onPress={onPress} />);

  const button = screen.getByRole("button", { name: "Alertas" });
  await userEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(1);

  await screen.rerender(<IconButton icon="bell" label="Alertas" onPress={onPress} isDisabled />);
  expect(screen.getByRole("button", { name: "Alertas" })).toBeDisabled();
});
