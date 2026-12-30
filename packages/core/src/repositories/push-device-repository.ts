import { registerPushDevice } from "@zenite/api-client";

import { sendRequest } from "./call-api";

/** Tells the API where to send the notices of this session. */
export async function savePushDevice(pushToken: string): Promise<void> {
  await sendRequest(() => registerPushDevice({ pushToken }));
}
