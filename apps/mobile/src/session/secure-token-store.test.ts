import * as SecureStore from "expo-secure-store";

import { secureTokenStore } from "./secure-token-store";

test("keeps the token only in the secure store of this device", async () => {
  expect(await secureTokenStore.read()).toBeNull();

  await secureTokenStore.save("abc");
  expect(await secureTokenStore.read()).toBe("abc");
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("zenite.session", "abc", {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });

  await secureTokenStore.clear();
  expect(await secureTokenStore.read()).toBeNull();
});
