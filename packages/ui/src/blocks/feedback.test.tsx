import { render, screen, userEvent } from "@testing-library/react-native";

import { AlertItem } from "./alert-item";
import { AlertStateCard } from "./alert-state-card";
import { CardSkeleton } from "./card-skeleton";
import { ErrorPanel } from "./error-panel";
import { MeasurementCard } from "./measurement-card";
import { Notice } from "./notice";
import { SlowHint } from "./slow-hint";
import { StatusLine } from "./status-line";

test("the state is written, not only a color", async () => {
  await render(<StatusLine title="Sem dados há 2 h 10 min" detail={null} tone="danger" />);
  expect(screen.getByText("Sem dados há 2 h 10 min")).toBeOnTheScreen();

  await screen.rerender(<StatusLine title="Online" detail="atualizado há 3 min" tone="ok" />);
  expect(screen.getByText("Online · atualizado há 3 min")).toBeOnTheScreen();
});

test("the notice is announced, and tries again", async () => {
  const onRetry = jest.fn();
  await render(<Notice text="O coletor não envia dados." onRetry={onRetry} isRetrying={false} />);

  expect(screen.getByRole("alert")).toHaveTextContent(/O coletor não envia dados\./);
  await userEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
  expect(onRetry).toHaveBeenCalledTimes(1);

  await screen.rerender(<Notice text="O coletor não envia dados." onRetry={onRetry} isRetrying />);
  expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeDisabled();
});

test("the error takes the place of the data", async () => {
  const onRetry = jest.fn();
  await render(<ErrorPanel text="Não consegui falar com o servidor." onRetry={onRetry} />);

  expect(screen.getByRole("alert")).toHaveTextContent(/Não consegui falar com o servidor\./);
  await userEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test("the hint of a slow wait", async () => {
  await render(<SlowHint visible={false} />);
  expect(screen.queryByText(/demorando/)).toBeNull();

  await screen.rerender(<SlowHint visible />);
  expect(screen.getByText("Está demorando mais que o normal.")).toBeOnTheScreen();
});

test("the shape of a card says that it is loading", async () => {
  await render(<CardSkeleton lines={3} />);
  expect(screen.getByLabelText("Carregando")).toBeBusy();
});

test("a measurement with its share, its frequency and its note", async () => {
  const quantity = { value: "1,78", unit: "kW" };
  await render(
    <MeasurementCard title="String DC1" quantity={quantity} detail="312 V · 5,7 A" aside="60,0 Hz" note="Última leitura 12:00" share={0.51} />,
  );

  for (const text of ["String DC1", "1,78 kW", "312 V · 5,7 A · 60,0 Hz", "Última leitura 12:00"]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
  expect(screen.getByTestId("share", { includeHiddenElements: true })).toHaveStyle({ width: "51%" });
});

test("the dark card has the details on the side, apart from each other", async () => {
  const quantity = { value: "3,42", unit: "kW" };
  await render(
    <MeasurementCard title="Saída" quantity={quantity} detail="221 V · 15,5 A" aside="60,0 Hz" note={null} tone="dark" />,
  );

  for (const text of ["3,42 kW", "221 V · 15,5 A", "60,0 Hz"]) expect(screen.getByText(text)).toBeOnTheScreen();
});

test("alerts", async () => {
  await render(
    <>
      <AlertStateCard title="1 alerta ativo" detail="Inversor em alarme" tone="danger" />
      <AlertItem name="Grid lost" level="Falha" summary="13:10 · em andamento" />
    </>,
  );

  for (const text of ["1 alerta ativo", "Inversor em alarme", "Grid lost", "Falha", "13:10 · em andamento"]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
});
