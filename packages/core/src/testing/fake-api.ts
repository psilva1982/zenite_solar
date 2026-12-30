import { AxiosError, CanceledError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";

import { httpClient } from "@zenite/api-client";

import {
  buildAlerts,
  buildCreatedSession,
  buildGeneration,
  buildInverter,
  buildOverview,
  buildSession,
  buildSettings,
} from "./fixtures";

const routes = {
  createSession: "POST /sessions",
  getCurrentSession: "GET /sessions/current",
  deleteCurrentSession: "DELETE /sessions/current",
  registerPushDevice: "PUT /sessions/current/push-device",
  getOverview: "GET /overview",
  getGeneration: "GET /generation",
  getInverter: "GET /inverter",
  getAlerts: "GET /alerts",
  getSettings: "GET /settings",
  updateSettings: "PUT /settings",
} as const;

export type OperationName = keyof typeof routes;

export interface FakeCall {
  operation: OperationName;
  params: Record<string, unknown>;
  body: unknown;
  authorization: string | null;
}

export type FakeAnswer =
  | { status?: number; body: unknown }
  | { status: number; problem: string }
  /** The connection is refused, the server takes too long, or never answers. */
  | "offline"
  | "timeout"
  | "pending";

export type FakeReply = FakeAnswer | ((call: FakeCall) => FakeAnswer | Promise<FakeAnswer>);

export interface FakeApi {
  calls: FakeCall[];
  count(operation: OperationName): number;
  set(operation: OperationName, reply: FakeReply): void;
  setAll(reply: FakeReply): void;
  restore(): void;
}

const defaults: Record<OperationName, FakeReply> = {
  createSession: ({ body }) => ({
    status: 201,
    body: buildCreatedSession({ token: (body as { client?: string }).client === "mobile" ? "new-token" : null }),
  }),
  getCurrentSession: { body: buildSession() },
  deleteCurrentSession: { status: 204, body: "" },
  registerPushDevice: { status: 204, body: "" },
  getOverview: { body: buildOverview() },
  getGeneration: ({ params }) => ({ body: buildGeneration(params.period as Parameters<typeof buildGeneration>[0]) }),
  getInverter: { body: buildInverter() },
  getAlerts: { body: buildAlerts() },
  getSettings: { body: buildSettings() },
  updateSettings: ({ body }) => ({ body: { ...buildSettings(), ...(body as object) } }),
};

/** Replaces the network under the real HTTP client. Without a reply, an operation answers with its fixture. */
export function installFakeApi(replies: Partial<Record<OperationName, FakeReply>> = {}): FakeApi {
  const current = { ...defaults, ...replies };
  const calls: FakeCall[] = [];
  const previousAdapter = httpClient.defaults.adapter;

  const adapter: AxiosAdapter = async (config) => {
    const call = readCall(config);
    calls.push(call);
    const reply = current[call.operation];
    return answer(config, await (typeof reply === "function" ? reply(call) : reply));
  };
  httpClient.defaults.adapter = adapter;

  return {
    calls,
    count: (operation) => calls.filter((call) => call.operation === operation).length,
    set: (operation, reply) => {
      current[operation] = reply;
    },
    setAll: (reply) => {
      for (const operation of Object.keys(routes) as OperationName[]) current[operation] = reply;
    },
    restore: () => {
      httpClient.defaults.adapter = previousAdapter;
    },
  };
}

function readCall(config: InternalAxiosRequestConfig): FakeCall {
  const route = `${config.method?.toUpperCase()} ${config.url}`;
  const operation = (Object.keys(routes) as OperationName[]).find((name) => routes[name] === route);
  if (!operation) throw new Error(`The contract has no route ${route}`);

  return {
    operation,
    params: { ...config.params },
    body: typeof config.data === "string" ? JSON.parse(config.data) : config.data,
    authorization: (config.headers.get("Authorization") as string | null) ?? null,
  };
}

function answer(config: InternalAxiosRequestConfig, reply: FakeAnswer): Promise<AxiosResponse> {
  if (reply === "offline") return Promise.reject(new AxiosError("Network Error", AxiosError.ERR_NETWORK, config));
  if (reply === "timeout") return Promise.reject(new AxiosError("timeout exceeded", AxiosError.ECONNABORTED, config));
  if (reply === "pending") {
    return new Promise((_, reject) => {
      config.signal?.addEventListener?.("abort", () => reject(new CanceledError(undefined, config)));
    });
  }

  const status = reply.status ?? 200;
  const data =
    "problem" in reply ? { type: "about:blank", title: "Error", status, code: reply.problem, detail: null } : reply.body;
  const response: AxiosResponse = { data, status, statusText: "", headers: {}, config };
  if (status < 400) return Promise.resolve(response);
  return Promise.reject(new AxiosError(`status ${status}`, AxiosError.ERR_BAD_RESPONSE, config, undefined, response));
}
