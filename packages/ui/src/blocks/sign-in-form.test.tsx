import { act, render, screen, userEvent } from "@testing-library/react-native";

import { SignInForm } from "./sign-in-form";

const enter = () => screen.getByRole("button", { name: "Entrar" });

const fill = async (user = userEvent.setup()) => {
  await user.type(screen.getByLabelText("E-mail"), " me@example.com ");
  await user.type(screen.getByLabelText("Senha"), "secret");
  return user;
};

test("needs both fields", async () => {
  await render(<SignInForm onSubmit={jest.fn()} error={null} footnote="O app não guarda a sua senha." />);
  expect(enter()).toBeDisabled();

  const user = userEvent.setup();
  await user.type(screen.getByLabelText("E-mail"), "me@example.com");
  expect(enter()).toBeDisabled();
  await user.type(screen.getByLabelText("Senha"), "secret");

  expect(enter()).toBeEnabled();
  expect(screen.getByText("O app não guarda a sua senha.")).toBeOnTheScreen();
});

test("sends once, however many presses there are", async () => {
  let finish = () => {};
  const onSubmit = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await render(<SignInForm onSubmit={onSubmit} error={null} footnote="" />);
  const user = await fill();

  await user.press(enter());
  await user.press(screen.getByRole("button", { name: "Entrar" }));

  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onSubmit).toHaveBeenCalledWith("me@example.com", "secret");
  expect(enter()).toBeDisabled();

  await act(async () => finish());
  expect(enter()).toBeEnabled();
});

test("shows and hides the password", async () => {
  await render(<SignInForm onSubmit={jest.fn()} error={null} footnote="" />);
  expect(screen.getByLabelText("Senha")).toHaveProp("secureTextEntry", true);

  await userEvent.press(screen.getByRole("button", { name: "Mostrar senha" }));
  expect(screen.getByLabelText("Senha")).toHaveProp("secureTextEntry", false);

  await userEvent.press(screen.getByRole("button", { name: "Ocultar senha" }));
  expect(screen.getByLabelText("Senha")).toHaveProp("secureTextEntry", true);
});

test("announces the error", async () => {
  await render(<SignInForm onSubmit={jest.fn()} error="E-mail ou senha incorretos." footnote="" />);

  expect(screen.getByRole("alert")).toHaveTextContent("E-mail ou senha incorretos.");
});
