export const INVALID_API_URL_TEXT = "Endereço do servidor inválido neste aplicativo.";

/**
 * Reads the address of the server from the environment. A wrong address stops the app when it starts, instead of
 * looking like a server that is down.
 */
export function readApiUrl(value: string | undefined, { requireHttps }: { requireHttps: boolean }): string {
  const address = value?.trim().replace(/\/+$/, "") ?? "";
  const [, protocol] = /^(https?):\/\/[^/\s]+/.exec(address) ?? [];

  if (!protocol) throw new Error("EXPO_PUBLIC_API_URL must be the address of the server, such as http://192.168.0.10:8080");
  if (requireHttps && protocol !== "https") throw new Error("EXPO_PUBLIC_API_URL must use HTTPS in production");
  return address;
}
