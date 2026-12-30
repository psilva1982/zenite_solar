import { deleteItemAsync, getItemAsync, setItemAsync, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from "expo-secure-store";

import type { TokenStore } from "@zenite/core";

const KEY = "zenite.session";

/** The only place of the token in the device. It does not go into backups. */
export const secureTokenStore: TokenStore = {
  read: () => getItemAsync(KEY),
  save: (token) => setItemAsync(KEY, token, { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
  clear: () => deleteItemAsync(KEY),
};
