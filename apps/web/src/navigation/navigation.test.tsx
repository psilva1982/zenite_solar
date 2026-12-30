import { act, screen } from "@testing-library/react";

import { buildOverview } from "@zenite/core/testing";

import { address, goBack, openPanel, pass, press, resizeTo, user } from "@/testing/open-panel";

const expired = { status: 401, problem: "session_expired" };
const nav = () => screen.getByRole("navigation", { name: "Principal" });

async function signIn(password = "secret") {
  await user().type(screen.getByLabelText("E-mail"), "me@example.com");
  await user().type(screen.getByLabelText("Senha"), `${password}{Enter}`);
  await pass(0);
}

test("with a session, opens the overview", async () => {
  await openPanel();

  expect(screen.getByRole("heading", { level: 1, name: "Visão geral" })).toBeTruthy();
  expect(document.title).toBe("Visão geral · Zênite");
});

test("without a session, opens the login, and then the overview", async () => {
  const api = await openPanel({ url: "/inverter", replies: { getCurrentSession: expired } });
  expect(screen.getByRole("heading", { level: 1, name: "Entre na sua conta" })).toBeTruthy();
  expect(address()).toBe("/sign-in");
  expect(screen.queryByText("Sua sessão terminou. Entre de novo.")).toBeNull();

  await signIn();

  expect(address()).toBe("/");
  expect(screen.getByRole("heading", { level: 1, name: "Visão geral" })).toBeTruthy();
  expect(api.calls.find(({ operation }) => operation === "createSession")?.body).toEqual({
    email: "me@example.com",
    password: "secret",
    client: "web",
  });
  expect(localStorage).toHaveLength(0);
  expect(sessionStorage).toHaveLength(0);
});

test("a wrong password is said, and the login stays", async () => {
  await openPanel({
    url: "/sign-in",
    replies: { getCurrentSession: expired, createSession: { status: 401, problem: "invalid_credentials" } },
  });

  await signIn("wrong");

  expect(screen.getByRole("alert").textContent).toBe("E-mail ou senha incorretos.");
  expect(address()).toBe("/sign-in");
});

test("a server that is down does not look like a session that ended", async () => {
  const api = await openPanel({ replies: { getCurrentSession: "offline" } });
  await pass(2000);
  expect(screen.getByRole("alert").textContent).toBe("Não consegui falar com o servidor.");
  expect(screen.queryByLabelText("Senha")).toBeNull();

  api.set("getCurrentSession", { body: { email: "me@example.com", expiresAt: "2027-02-19T13:53:00-03:00" } });
  await press("Tentar de novo");

  expect(screen.getByRole("heading", { level: 1, name: "Visão geral" })).toBeTruthy();
});

test("a server that takes too long is not a blank page", async () => {
  await openPanel({ replies: { getCurrentSession: "pending" } });
  await pass(11_000);

  expect(screen.getByText("Está demorando mais que o normal.")).toBeTruthy();
});

test("a session that ends goes back to the login, with the reason", async () => {
  const api = await openPanel();
  api.setAll(expired);

  await press("Atualizar");

  expect(address()).toBe("/sign-in");
  expect(screen.getByText("Sua sessão terminou. Entre de novo.")).toBeTruthy();
});

test("the menu goes to each screen, and the browser comes back", async () => {
  await openPanel();

  for (const [name, path] of [["Histórico", "/history"], ["Inversor", "/inverter"], ["Ajustes", "/settings"]] as const) {
    await press(name, "link");
    expect(address()).toBe(path);
    expect(screen.getByRole("heading", { level: 1, name })).toBeTruthy();
    expect(screen.getByRole("link", { name }).getAttribute("aria-current")).toBe("page");
    expect(document.title).toBe(`${name} · Zênite`);
  }
  await goBack();
  expect(screen.getByRole("heading", { level: 1, name: "Inversor" })).toBeTruthy();
});

test("the menu says how the plant is", async () => {
  await openPanel();
  expect(nav().textContent).toContain("Coletor online");
  expect(nav().textContent).toContain("Atualizado há 3 min");
});

test("the situation is in the menu and in the notice", async () => {
  await openPanel({ replies: { getOverview: { body: buildOverview({ status: "no_data" }) } } });

  expect(nav().textContent).toContain("Sem dados há 3 min");
  expect(screen.getByRole("alert").textContent).toMatch(/^O coletor não envia dados desde/);
});

test("in a narrow window the menu goes to the bottom", async () => {
  await openPanel({ width: 1024 });
  expect(nav().textContent).toContain("Coletor online");

  resizeTo(1023);
  expect(nav().textContent).toBe("Visão geralHistóricoInversorAjustes");

  await press("Ajustes", "link");
  expect(address()).toBe("/settings");

  resizeTo(1024);
  expect(nav().textContent).toContain("Coletor online");
});

test("an unknown address opens the overview", async () => {
  await openPanel({ url: "/nothing-here" });
  expect(screen.getByRole("heading", { level: 1, name: "Visão geral" })).toBeTruthy();
});

test("a narrow window, without the side menu, still says how the plant is", async () => {
  await openPanel({ width: 800 });
  expect(screen.getByText("Coletor online · atualizado há 3 min")).toBeTruthy();

  resizeTo(1440);
  expect(screen.queryByText("Coletor online · atualizado há 3 min")).toBeNull();
  expect(screen.getByText("Coletor online")).toBeTruthy();
});

describe("the entrance of a page", () => {
  /** How far each thing still is from its place, in the order of the page. */
  const heights = () =>
    screen.getAllByTestId("entrance").map(({ style }) => Number(/translateY\((-?[\d.]+)px\)/.exec(style.transform)?.[1] ?? 0));
  const isAtRest = () => heights().every((height) => height === 0);
  /** All at once, and not frame by frame, which takes much longer. */
  const rest = () => act(() => jest.advanceTimersByTime(1200));

  /** The first frames went by before the test looks, so only the side is known. */
  function expectFrom(side: "above" | "below") {
    const last = heights().at(-1) ?? 0;
    if (side === "below") expect(last).toBeGreaterThan(0);
    else expect(last).toBeLessThan(0);
  }

  test.each([1440, 800])("comes from the side of the menu, also with the buttons of the browser, at %i px", async (width) => {
    await openPanel({ url: "/history", width });
    rest();
    expect(isAtRest()).toBe(true);

    await press("Inversor", "link");
    expectFrom("below");
    rest();
    expect(isAtRest()).toBe(true);

    await press("Visão geral", "link");
    expectFrom("above");
    rest();

    await goBack();
    expect(screen.getByRole("heading", { level: 1, name: "Inversor" })).toBeTruthy();
    expectFrom("below");
  });

  test("another period is not an entrance", async () => {
    await openPanel({ url: "/history" });
    rest();

    await press("Ano");
    expect(isAtRest()).toBe(true);
    await press("Dia");
    await press("Mês");
    expect(isAtRest()).toBe(true);
  });

  test("a new reading does not enter again", async () => {
    await openPanel();
    rest();

    await press("Atualizar");
    expect(isAtRest()).toBe(true);
  });
});
