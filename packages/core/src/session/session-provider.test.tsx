import { useQueries } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";

import { AppError } from "../errors/app-error";
import { useOverview } from "../hooks/use-overview";
import { useUpdateSettings } from "../hooks/use-update-settings";
import { fetchAlerts, fetchInverter, fetchOverview } from "../repositories/plant-repository";
import { installFakeApi, type FakeApi } from "../testing";

import { SessionProvider } from "./session-provider";
import type { TokenStore } from "./token-store";
import { useSession } from "./use-session";

const ENDED = "Sua sessão terminou. Entre de novo.";
const expired = { status: 401, problem: "session_expired" };

let api: FakeApi;

beforeEach(() => {
  api = installFakeApi();
});
afterEach(() => api.restore());

const buildStore = (saved: string | null = null) => {
  let token = saved;
  return {
    read: jest.fn(async () => token),
    save: jest.fn(async (value: string) => {
      token = value;
    }),
    clear: jest.fn(async () => {
      token = null;
    }),
  } satisfies TokenStore;
};

const open = (client: "web" | "mobile", tokenStore?: TokenStore, onSignOut?: () => Promise<void>) =>
  renderHook(() => useSession(), {
    wrapper: ({ children }: PropsWithChildren) => (
      <SessionProvider apiUrl="http://api" client={client} tokenStore={tokenStore} onSignOut={onSignOut}>
        {children}
      </SessionProvider>
    ),
  });

/** The session, and three screens that read the API while it is open. */
const openWithData = (client: "web" | "mobile", tokenStore?: TokenStore, onSignOut?: () => Promise<void>) =>
  renderHook(
    () => {
      const session = useSession();
      const overview = useOverview();
      useQueries({
        queries: [
          { queryKey: ["a"], queryFn: () => fetchInverter() },
          { queryKey: ["b"], queryFn: () => fetchAlerts() },
          { queryKey: ["c"], queryFn: () => fetchOverview() },
        ],
      });
      return { session, overview };
    },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <SessionProvider apiUrl="http://api" client={client} tokenStore={tokenStore} onSignOut={onSignOut}>
          {children}
        </SessionProvider>
      ),
    },
  );

describe("mobile", () => {
  test("opens with the saved token, without asking the API", async () => {
    const { result } = open("mobile", buildStore("saved"));

    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("signed_in"));
    expect(api.calls).toEqual([]);
  });

  test("opens the login without a token", async () => {
    const { result } = open("mobile", buildStore());

    await waitFor(() => expect(result.current.status).toBe("signed_out"));
    expect(result.current.endedMessage).toBeNull();
  });

  test("a token that cannot be read is thrown away", async () => {
    const store = { ...buildStore(), read: jest.fn().mockRejectedValue(new Error("Could not decrypt the value")) };
    const { result } = open("mobile", store);

    await waitFor(() => expect(result.current.status).toBe("signed_out"));
    expect(store.clear).toHaveBeenCalledTimes(1);
  });

  test("a token that can be neither read nor thrown away still opens the login", async () => {
    const broken = jest.fn().mockRejectedValue(new Error("keystore"));
    const { result } = open("mobile", { ...buildStore(), read: broken, clear: broken });

    await waitFor(() => expect(result.current.status).toBe("signed_out"));
  });

  test("the login saves the token and uses it", async () => {
    const store = buildStore();
    const { result } = open("mobile", store);
    await waitFor(() => expect(result.current.status).toBe("signed_out"));

    await act(() => result.current.signIn("me@example.com", "secret"));

    expect(result.current.status).toBe("signed_in");
    expect(store.save).toHaveBeenCalledWith("new-token");
    await fetchOverview();
    expect(api.calls.at(-1)).toMatchObject({ operation: "getOverview", authorization: "Bearer new-token" });
  });

  test("leaves even with the server down", async () => {
    const store = buildStore("saved");
    const { result } = openWithData("mobile", store);
    await waitFor(() => expect(result.current.overview.data).toBeDefined());
    api.setAll("offline");

    await act(() => result.current.session.signOut());

    expect(result.current.session).toMatchObject({ status: "signed_out", endedMessage: null });
    expect(store.clear).toHaveBeenCalled();
    expect(result.current.overview.data).toBeUndefined();
  });

  test("does not wait forever for the server when leaving", async () => {
    const { result } = open("mobile", buildStore("saved"));
    await waitFor(() => expect(result.current.status).toBe("signed_in"));
    api.set("deleteCurrentSession", "pending");
    jest.useFakeTimers();

    await act(async () => {
      void result.current.signOut();
      await jest.advanceTimersByTimeAsync(5000);
    });

    expect(result.current.status).toBe("signed_out");
    jest.useRealTimers();
  });

  test("enters even when the device cannot keep the token", async () => {
    const store = { ...buildStore(), save: jest.fn().mockRejectedValue(new Error("keystore")) };
    const { result } = open("mobile", store);
    await waitFor(() => expect(result.current.status).toBe("signed_out"));

    await act(() => result.current.signIn("me@example.com", "secret"));

    expect(result.current.status).toBe("signed_in");
  });

  test("leaving ends the session in the API with its own token", async () => {
    const { result } = open("mobile", buildStore("saved"));
    await waitFor(() => expect(result.current.status).toBe("signed_in"));

    await act(() => result.current.signOut());

    expect(api.calls).toMatchObject([{ operation: "deleteCurrentSession", authorization: "Bearer saved" }]);
  });

  test("tells the app that the person left, and only then", async () => {
    const onSignOut = jest.fn(async () => {});
    const { result } = open("mobile", buildStore("saved"), onSignOut);
    await waitFor(() => expect(result.current.status).toBe("signed_in"));
    expect(onSignOut).not.toHaveBeenCalled();

    await act(() => result.current.signOut());

    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  test("a session that ends by itself is not the person leaving", async () => {
    const onSignOut = jest.fn(async () => {});
    const { result } = openWithData("mobile", buildStore("saved"), onSignOut);
    await waitFor(() => expect(result.current.overview.data).toBeDefined());
    api.setAll(expired);

    await act(async () => {
      await result.current.overview.refetch();
    });

    await waitFor(() => expect(result.current.session.status).toBe("signed_out"));
    expect(onSignOut).not.toHaveBeenCalled();
  });

  test.each([
    ["rejects", () => Promise.reject(new Error("firebase"))],
    [
      "throws",
      () => {
        throw new Error("firebase");
      },
    ],
  ])("leaves, and ends the session in the API, when the app %s", async (_, onSignOut) => {
    const { result } = open("mobile", buildStore("saved"), onSignOut);
    await waitFor(() => expect(result.current.status).toBe("signed_in"));

    await act(() => result.current.signOut());

    expect(result.current.status).toBe("signed_out");
    expect(api.count("deleteCurrentSession")).toBe(1);
  });

  test("the server and the app share the time limit when leaving", async () => {
    const onSignOut = jest.fn(() => new Promise<void>(() => {}));
    const { result } = open("mobile", buildStore("saved"), onSignOut);
    await waitFor(() => expect(result.current.status).toBe("signed_in"));
    api.set("deleteCurrentSession", "pending");
    jest.useFakeTimers();

    await act(async () => {
      void result.current.signOut();
      await jest.advanceTimersByTimeAsync(4999);
    });
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("signed_in");

    await act(() => jest.advanceTimersByTimeAsync(1));
    expect(result.current.status).toBe("signed_out");
    jest.useRealTimers();
  });
});

describe("web", () => {
  test("opens with a valid cookie", async () => {
    const { result } = open("web");

    await waitFor(() => expect(result.current.status).toBe("signed_in"));
    expect(api.count("getCurrentSession")).toBe(1);
  });

  test("opens the login without a message when there was no session", async () => {
    api.set("getCurrentSession", expired);
    const { result } = open("web");

    await waitFor(() => expect(result.current.status).toBe("signed_out"));
    expect(result.current.endedMessage).toBeNull();
  });

  test("a server that is down is not the end of the session", async () => {
    api.set("getCurrentSession", "offline");
    const { result } = open("web");
    // It tries once more, a second later.
    await waitFor(() => expect(result.current).toMatchObject({ status: "failed", error: { code: "server_unreachable" } }), {
      timeout: 3000,
    });
    expect(api.count("getCurrentSession")).toBe(2);

    api.set("getCurrentSession", { body: { email: "me@example.com", expiresAt: "2027-02-19T13:53:00-03:00" } });
    act(() => result.current.retry());

    await waitFor(() => expect(result.current).toMatchObject({ status: "signed_in", error: null }));
  });

  test("cannot leave without the server, which owns the cookie", async () => {
    const { result } = open("web");
    await waitFor(() => expect(result.current.status).toBe("signed_in"));
    api.set("deleteCurrentSession", "offline");

    await act(async () => {
      await expect(result.current.signOut()).rejects.toMatchObject({ code: "server_unreachable" });
    });

    expect(result.current.status).toBe("signed_in");
  });

  test("leaving a session that had already ended is leaving", async () => {
    const { result } = open("web");
    await waitFor(() => expect(result.current.status).toBe("signed_in"));
    api.set("deleteCurrentSession", expired);

    await act(() => result.current.signOut());

    expect(result.current).toMatchObject({ status: "signed_out", endedMessage: null });
  });
});

describe.each(["web", "mobile"] as const)("%s", (client) => {
  const openSignedIn = async () => {
    const store = client === "mobile" ? buildStore("saved") : undefined;
    const view = openWithData(client, store);
    await waitFor(() => expect(view.result.current.overview.data).toBeDefined());
    return { ...view, store };
  };

  test("a session that ends in several calls at once opens the login once, without the data", async () => {
    const { result, store } = await openSignedIn();
    api.setAll(expired);

    await act(async () => {
      await result.current.overview.refetch();
    });

    await waitFor(() => expect(result.current.session).toMatchObject({ status: "signed_out", endedMessage: ENDED }));
    expect(result.current.overview.data).toBeUndefined();
    if (store) expect(store.clear).toHaveBeenCalled();
  });

  test("a wrong password ends nothing", async () => {
    api.set("getCurrentSession", expired);
    api.set("createSession", { status: 401, problem: "invalid_credentials" });
    const { result } = open(client, buildStore());
    await waitFor(() => expect(result.current.status).toBe("signed_out"));

    await act(async () => {
      await expect(result.current.signIn("me@example.com", "x")).rejects.toBeInstanceOf(AppError);
    });

    expect(result.current).toMatchObject({ status: "signed_out", endedMessage: null });
  });

  test("a new login clears the message of the previous one", async () => {
    const { result } = await openSignedIn();
    api.setAll(expired);
    await act(async () => {
      await result.current.overview.refetch();
    });
    await waitFor(() => expect(result.current.session.endedMessage).toBe(ENDED));
    api.restore();
    api = installFakeApi();

    await act(() => result.current.session.signIn("me@example.com", "secret"));

    expect(result.current.session).toMatchObject({ status: "signed_in", endedMessage: null });
  });

  test("a late answer of the previous session does not end the new one", async () => {
    let answerLate = (_: typeof expired) => {};
    const lateAnswer = new Promise<typeof expired>((resolve) => {
      answerLate = resolve;
    });
    const store = client === "mobile" ? buildStore("saved") : undefined;
    const { result } = renderHook(() => ({ session: useSession(), update: useUpdateSettings() }), {
      wrapper: ({ children }: PropsWithChildren) => (
        <SessionProvider apiUrl="http://api" client={client} tokenStore={store}>
          {children}
        </SessionProvider>
      ),
    });
    await waitFor(() => expect(result.current.session.status).toBe("signed_in"));
    api.set("updateSettings", () => lateAnswer);
    act(() => result.current.update.mutate({ tariffPerKwh: 1, refreshIntervalMinutes: 5 }));
    await waitFor(() => expect(api.count("updateSettings")).toBe(1));

    await act(() => result.current.session.signOut());
    await act(() => result.current.session.signIn("me@example.com", "secret"));
    await act(async () => {
      answerLate(expired);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(result.current.session).toMatchObject({ status: "signed_in", endedMessage: null });
  });
});
