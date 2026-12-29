import { render, screen } from "@testing-library/react-native";

import { StatCard } from "./stat-card";

const note = { strong: "+8%", text: "que ontem", panelText: "que ontem neste horário" };
const quantity = { value: "18,6", unit: "kWh" };

test("shows the short texts on the phone", async () => {
  await render(<StatCard title="Hoje" panelTitle="Hoje, até agora" quantity={quantity} note={note} />);

  expect(screen.getByText("Hoje")).toBeOnTheScreen();
  expect(screen.getByText("18,6 kWh")).toBeOnTheScreen();
  expect(screen.getByText("+8% que ontem")).toBeOnTheScreen();
});

test("shows the long texts on the panel", async () => {
  await render(<StatCard title="Hoje" panelTitle="Hoje, até agora" quantity={quantity} note={note} size="panel" />);

  expect(screen.getByText("Hoje, até agora")).toBeOnTheScreen();
  expect(screen.getByText("+8% que ontem neste horário")).toBeOnTheScreen();
});

test("a big number shrinks instead of being cut or pushing the card", async () => {
  await render(<StatCard title="Hoje" quantity={quantity} note={null} />);

  expect(screen.getByText("18,6 kWh")).toHaveProp("numberOfLines", 1);
  expect(screen.getByText("18,6 kWh")).toHaveProp("adjustsFontSizeToFit", true);
  expect(screen.getByText("18,6 kWh")).toHaveProp("maxFontSizeMultiplier", 1.3);
});

test("a missing number has no unit, and money has the unit first", async () => {
  await render(
    <>
      <StatCard title="Hoje" quantity={{ value: "—", unit: "" }} note={null} />
      <StatCard title="Economia" quantity={{ value: "486", unit: "R$", unitFirst: true }} note={null} />
    </>,
  );

  expect(screen.getByText("—")).toBeOnTheScreen();
  expect(screen.getByText("R$ 486")).toBeOnTheScreen();
});
