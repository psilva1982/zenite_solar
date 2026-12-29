const items = new Map<string, string>();

export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 5;

export const getItemAsync = jest.fn(async (key: string) => items.get(key) ?? null);

export const setItemAsync = jest.fn(async (key: string, value: string) => {
  items.set(key, value);
});

export const deleteItemAsync = jest.fn(async (key: string) => {
  items.delete(key);
});
