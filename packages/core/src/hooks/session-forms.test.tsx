import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";

import { SessionProvider } from "../session/session-provider";
import { useSession } from "../session/use-session";
import { installFakeApi, type FakeApi } from "../testing";

import { useSignInForm } from "./use-sign-in-form";
import { useSignOut } from "./use-sign-out";

const expired = { status: 401, problem: "session_expired" };
let api: FakeApi;

afterEach(() => api.restore());

function Web({ children }: PropsWithChildren) {
  return (
    <SessionProvider apiUrl="http://api" client="web">
      {children}
    </SessionProvider>
  );
}

async function open<T>(hook: () => T, replies: Parameters<typeof installFakeApi>[0]) {
  api = installFakeApi(replies);
  const { result } = renderHook(() => ({ form: hook(), session: useSession() }), { wrapper: Web });
  await act(async () => {});
  return result;
}

describe("sign in", () => {
  test("says what went wrong, and forgets it on the next attempt", async () => {
    const result = await open(useSignInForm, {
      getCurrentSession: expired,
      createSession: { status: 401, problem: "invalid_credentials" },
    });
    expect(result.current.form.errorText).toBeNull();

    await act(() => result.current.form.submit("me@example.com", "wrong"));
    expect(result.current.form.errorText).toBe("E-mail ou senha incorretos.");

    api.set("createSession", { status: 201, body: { token: null, expiresAt: "2027-02-27T13:53:00-03:00" } });
    await act(() => result.current.form.submit("me@example.com", "secret"));
    expect(result.current.form.errorText).toBeNull();
    expect(result.current.session.status).toBe("signed_in");
  });
});

test("an e-mail that the server refuses is not a failure of the server", async () => {
  const result = await open(useSignInForm, {
    getCurrentSession: expired,
    createSession: { status: 400, problem: "invalid_request" },
  });

  await act(() => result.current.form.submit("me.example.com", "secret"));

  expect(result.current.form.errorText).toBe("Confira o que você digitou.");
});

describe("sign out", () => {
  test.each([
    ["offline" as const, "Não consegui sair. O servidor não respondeu."],
    [{ status: 500, problem: "internal_error" }, "Não consegui sair. Algo deu errado no servidor. Tente de novo."],
  ])("a failure keeps the session: %p", async (reply, text) => {
    const result = await open(useSignOut, { deleteCurrentSession: reply });

    await act(() => result.current.form.leave());

    expect(result.current.form).toMatchObject({ errorText: text, isLeaving: false });
    expect(result.current.session.status).toBe("signed_in");
  });

  test("closes the session", async () => {
    const result = await open(useSignOut, {});
    await act(() => result.current.form.leave());
    expect(result.current.session.status).toBe("signed_out");
  });
});
