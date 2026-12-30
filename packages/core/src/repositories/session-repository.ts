import {
  createSession,
  deleteCurrentSession,
  getCurrentSession,
  type CreatedSession,
  type CreateSessionRequest,
  type Session,
} from "@zenite/api-client";
import { CreateSessionResponse, GetCurrentSessionResponse } from "@zenite/api-client/schemas";

import { AppError } from "../errors/app-error";

import { callApi, sendRequest } from "./call-api";

/** Only the mobile app receives a token. The session of the web app is a cookie that no script can read. */
export async function openSession(request: CreateSessionRequest): Promise<CreatedSession> {
  const session = await callApi(() => createSession(request), CreateSessionResponse);
  if (request.client === "mobile" && !session.token) throw new AppError("outdated_app");
  return session;
}

export function fetchCurrentSession(signal?: AbortSignal): Promise<Session> {
  return callApi(() => getCurrentSession(undefined, signal), GetCurrentSessionResponse);
}

export async function closeSession(): Promise<void> {
  await sendRequest(() => deleteCurrentSession());
}
