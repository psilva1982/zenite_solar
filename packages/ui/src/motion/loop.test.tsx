import { render, screen } from "@testing-library/react-native";

import { StatusLine } from "../blocks/status-line";

import { useIsStill } from "./use-is-still";

jest.mock("./use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

afterEach(() => jest.mocked(useIsStill).mockReturnValue(false));

const ring = () => screen.queryByTestId("loop-pulse", { includeHiddenElements: true });

test("the state only pulses when it is live, and the pulse is not read", async () => {
  await render(<StatusLine title="Online" detail={null} tone="ok" />);
  expect(ring()).toBeNull();

  await screen.rerender(<StatusLine title="Online" detail={null} tone="ok" isLive />);
  expect(ring()).toBeOnTheScreen();
  expect(screen.queryByTestId("loop-pulse")).toBeNull();

  await screen.rerender(<StatusLine title="Em repouso" detail={null} tone="idle" />);
  expect(ring()).toBeNull();
});

test("with reduced motion there is no pulse", async () => {
  jest.mocked(useIsStill).mockReturnValue(true);
  await render(<StatusLine title="Online" detail={null} tone="ok" isLive />);

  expect(ring()).toBeNull();
});
