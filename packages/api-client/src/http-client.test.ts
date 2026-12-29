import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

import { configureHttpClient, getOverview, httpClient } from ".";

let requests: InternalAxiosRequestConfig[];

const recordRequest: AxiosAdapter = async (config) => {
  requests.push(config);
  return { data: {}, status: 200, statusText: "OK", headers: {}, config };
};

beforeEach(() => {
  requests = [];
  httpClient.defaults.adapter = recordRequest;
});

const lastRequest = () => {
  const request = requests.at(-1);
  if (!request) throw new Error("no request was sent");
  return request;
};

test("calls the versioned route of the configured server", async () => {
  configureHttpClient({ baseUrl: "http://192.168.0.10:8080", withCredentials: false });

  await getOverview();

  expect(httpClient.getUri(lastRequest())).toBe("http://192.168.0.10:8080/v1/overview");
});

test("sends the token of the moment", async () => {
  let token: string | null = null;
  configureHttpClient({ baseUrl: "http://api", withCredentials: false, getToken: () => token });

  await getOverview();
  expect(lastRequest().headers.has("Authorization")).toBe(false);

  token = "abc";
  await getOverview();
  expect(lastRequest().headers.get("Authorization")).toBe("Bearer abc");
});

test("stops sending the token when configured without one", async () => {
  configureHttpClient({ baseUrl: "http://api", withCredentials: false, getToken: () => "abc" });
  configureHttpClient({ baseUrl: "http://api", withCredentials: true });

  await getOverview();

  expect(lastRequest().headers.has("Authorization")).toBe(false);
});

test("sends the cookie only when asked to, and waits as long as the server", async () => {
  configureHttpClient({ baseUrl: "http://api", withCredentials: true });
  await getOverview();
  expect(lastRequest()).toMatchObject({ withCredentials: true, timeout: 120_000 });

  configureHttpClient({ baseUrl: "http://api", withCredentials: false });
  await getOverview();
  expect(lastRequest().withCredentials).toBe(false);
});

test("passes the signal that cancels the request", async () => {
  configureHttpClient({ baseUrl: "http://api", withCredentials: false });
  const { signal } = new AbortController();

  await getOverview(undefined, signal);

  expect(lastRequest().signal).toBe(signal);
});
