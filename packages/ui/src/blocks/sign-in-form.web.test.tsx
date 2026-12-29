import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { SignInForm } from "./sign-in-form";

test("lets the browser fill the fields in, and Enter sends them", async () => {
  const onSubmit = jest.fn(async () => {});
  render(<SignInForm onSubmit={onSubmit} error={null} footnote="" variant="panel" />);
  const email = screen.getByLabelText("E-mail");
  const password = screen.getByLabelText("Senha");

  expect(email.getAttribute("autocomplete")).toBe("email");
  expect(email.getAttribute("type")).toBe("email");
  expect(password.getAttribute("autocomplete")).toBe("current-password");
  expect(password.getAttribute("type")).toBe("password");

  const user = userEvent.setup();
  await user.type(email, "me@example.com");
  await user.type(password, "secret{Enter}");
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onSubmit).toHaveBeenCalledWith("me@example.com", "secret");
});

test("Enter does nothing while a field is empty", async () => {
  const onSubmit = jest.fn(async () => {});
  render(<SignInForm onSubmit={onSubmit} error={null} footnote="" variant="panel" />);

  await userEvent.type(screen.getByLabelText("Senha"), "secret{Enter}");

  expect(onSubmit).not.toHaveBeenCalled();
});

test("the keyboard reaches the button that shows the password", async () => {
  render(<SignInForm onSubmit={jest.fn()} error={null} footnote="" variant="panel" />);
  const user = userEvent.setup();

  await user.tab();
  await user.tab();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mostrar senha" }));
  await user.keyboard("{Enter}");

  expect(screen.getByLabelText("Senha")).toHaveProperty("type", "text");
});

test("Enter in the e-mail goes to the password, and sends when both are filled", async () => {
  const onSubmit = jest.fn(async () => {});
  render(<SignInForm onSubmit={onSubmit} error={null} footnote="" variant="panel" />);
  const user = userEvent.setup();

  await user.type(screen.getByLabelText("E-mail"), "me@example.com{Enter}");
  expect(document.activeElement).toBe(screen.getByLabelText("Senha"));
  await user.type(screen.getByLabelText("Senha"), "secret");
  await user.type(screen.getByLabelText("E-mail"), "{Enter}");

  expect(onSubmit).toHaveBeenCalledWith("me@example.com", "secret");
});
