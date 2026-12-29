import { create, type AxiosError, type AxiosRequestConfig } from "axios";

/** The API may wait for Solarman in several calls in a row, and gives up after this time. */
const TIMEOUT_MS = 120_000;

export interface HttpClientOptions {
  /** Address of the server, without /v1. */
  baseUrl: string;
  /** True on the web, where the session is a cookie. */
  withCredentials: boolean;
  /** Token of the current session, on mobile. */
  getToken?: () => string | null;
}

let getToken: HttpClientOptions["getToken"];

export const httpClient = create({ timeout: TIMEOUT_MS });

httpClient.interceptors.request.use((config) => {
  const token = getToken?.();
  if (token) config.headers.set("Authorization", `Bearer ${token}`);
  return config;
});

export function configureHttpClient(options: HttpClientOptions): void {
  httpClient.defaults.baseURL = `${options.baseUrl}/v1`;
  httpClient.defaults.withCredentials = options.withCredentials;
  getToken = options.getToken;
}

/** Used by the generated code. */
export async function request<T>(config: AxiosRequestConfig, options?: AxiosRequestConfig): Promise<T> {
  const { data } = await httpClient.request<T>({ ...config, ...options });
  return data;
}

export type ErrorType<T> = AxiosError<T>;
export type BodyType<T> = T;
