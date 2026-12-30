export const INVALID_API_URL_TEXT = "Endereço do servidor inválido neste aplicativo.";

/**
 * Reads the address of the server from the environment. Null when it is wrong: the app says so when it opens, instead
 * of looking like a server that is down.
 */
export function readApiUrl(value: string | undefined, { requireHttps }: { requireHttps: boolean }): string | null {
  const address = value?.trim().replace(/\/+$/, "") ?? "";
  const [, protocol] = /^(https?):\/\/[^/\s]+/.exec(address) ?? [];

  if (!protocol) return refuse("EXPO_PUBLIC_API_URL must be the address of the server, such as http://192.168.0.10:8080");
  if (requireHttps && protocol !== "https") return refuse("EXPO_PUBLIC_API_URL must use HTTPS in production");
  return address;
}

function refuse(reason: string): null {
  // eslint-disable-next-line no-console -- the only way to reach who built the app: the person using it sees a short text.
  console.error(reason);
  return null;
}
