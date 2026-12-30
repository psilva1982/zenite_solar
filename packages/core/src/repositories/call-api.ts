import { isAxiosError, isCancel } from "axios";
import { z } from "zod";

import { AppError, type AppErrorCode } from "../errors/app-error";

const problemSchema = z.object({ code: z.string() });

/** Codes of the API that the app explains. The others are just an error of the server. */
const KNOWN_CODES: readonly AppErrorCode[] = [
  "session_expired",
  "solarman_unavailable",
  "quota_exhausted",
  "invalid_request",
  "invalid_credentials",
  "too_many_attempts",
  "login_blocked",
];

/** Calls the API and checks the answer, because the generated client trusts it. */
export async function callApi<T>(send: () => Promise<unknown>, schema: z.ZodType<T>): Promise<T> {
  const answer = schema.safeParse(await sendRequest(send));
  if (!answer.success) throw new AppError("outdated_app");
  return answer.data;
}

export async function sendRequest<T>(send: () => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (error) {
    if (isCancel(error)) throw error;
    throw readHttpError(error);
  }
}

/** Leaves the original error behind, because it has the request, and the request may have the password. */
function readHttpError(error: unknown): AppError {
  if (!isAxiosError(error)) return new AppError("server_error");
  if (!error.response) return new AppError("server_unreachable");

  const { status, data } = error.response;
  const problem = problemSchema.safeParse(data);
  const code = KNOWN_CODES.find((known) => known === problem.data?.code);
  return new AppError(code ?? "server_error", status);
}
