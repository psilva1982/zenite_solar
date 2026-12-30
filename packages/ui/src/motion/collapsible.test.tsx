import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";

import { Notice } from "../blocks/notice";
import { settle, styleOf } from "../testing/motion";

import { Collapsible } from "./collapsible";
import { useIsStill } from "./use-is-still";

jest.mock("./use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

const onRetry = jest.fn();

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.mocked(useIsStill).mockReturnValue(false);
  onRetry.mockClear();
  jest.useRealTimers();
});

const HEIGHT = 62;
const hidden = { includeHiddenElements: true };
const notice = (text: string | null) => (
  <Collapsible isOpen={text !== null} gap={14}>
    {text !== null && <Notice text={text} onRetry={onRetry} isRetrying={false} />}
  </Collapsible>
);

const isThere = () => screen.queryByTestId("collapsible", hidden) !== null;
const space = () => styleOf(screen.getByTestId("collapsible", hidden));
const measure = () =>
  fireEvent(screen.getByTestId("collapsible-content", hidden), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 300, height: HEIGHT } },
  });

async function open(text = "Sem conexão.") {
  await render(notice(text));
  await measure();
}

test("opens from nothing to its height, and then lets the content decide", async () => {
  await render(notice(null));
  expect(isThere()).toBe(false);

  await screen.rerender(notice("Sem conexão."));
  await measure();
  expect(screen.getByRole("alert")).toHaveTextContent("Sem conexão.");
  expect(space()).toMatchObject({ height: 0, marginBottom: -14 });

  await settle(60);
  const { height, marginBottom } = space() as { height: number; marginBottom: number };
  expect(height).toBeGreaterThan(0);
  expect(height).toBeLessThan(HEIGHT);
  expect(marginBottom).toBeCloseTo(-14 * (1 - height / HEIGHT), 5);

  await settle();
  expect(space()).toMatchObject({ height: "auto", marginBottom: 0 });
});

test("open from the start, it is in place", async () => {
  await open();
  expect(space()).toMatchObject({ height: "auto", marginBottom: 0 });
});

test("what leaves is not read and does not answer, and then it is gone", async () => {
  await open();
  const button = screen.getByRole("button", { name: "Tentar de novo" });
  await screen.rerender(notice(null));

  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("alert", hidden)).toHaveTextContent("Sem conexão.");
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(button);
  expect(onRetry).not.toHaveBeenCalled();

  await settle(280);
  expect(isThere()).toBe(false);
});

test("one that comes back while closing ends open, with the new text", async () => {
  await open();
  await screen.rerender(notice(null));
  await settle(100);
  const { height } = space() as { height: number };
  expect(height).toBeLessThan(HEIGHT);

  await screen.rerender(notice("Limite atingido."));
  expect(space().height).toBeCloseTo(height, 0);
  await settle();

  expect(space()).toMatchObject({ height: "auto", marginBottom: 0 });
  expect(screen.getByRole("alert")).toHaveTextContent("Limite atingido.");
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(screen.getByRole("button"));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test("with reduced motion it opens and closes at once", async () => {
  jest.mocked(useIsStill).mockReturnValue(true);
  await render(notice(null));
  await screen.rerender(notice("Sem conexão."));
  expect(space()).toMatchObject({ height: "auto", marginBottom: 0 });

  await screen.rerender(notice(null));
  expect(isThere()).toBe(false);
});
