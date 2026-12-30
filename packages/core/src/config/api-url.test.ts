import { readApiUrl } from "./api-url";

let explain: jest.SpyInstance;
beforeEach(() => {
  explain = jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => explain.mockRestore());

test.each([
  ["http://192.168.0.10:8080", "http://192.168.0.10:8080"],
  ["http://192.168.0.10:8080/", "http://192.168.0.10:8080"],
  [" https://zenite.example.com/ ", "https://zenite.example.com"],
])("development accepts %p", (value, expected) => {
  expect(readApiUrl(value, { requireHttps: false })).toBe(expected);
});

test("production accepts only HTTPS", () => {
  expect(readApiUrl("https://zenite.example.com", { requireHttps: true })).toBe("https://zenite.example.com");
  expect(readApiUrl("http://zenite.example.com", { requireHttps: true })).toBeNull();
  expect(explain).toHaveBeenCalledWith(expect.stringContaining("HTTPS"));
});

test.each([undefined, "", "abc", "192.168.0.10:8080", "ftp://example.com", "https://"])("refuses %p, and explains it to who built the app", (value) => {
  expect(readApiUrl(value, { requireHttps: false })).toBeNull();
  expect(explain).toHaveBeenCalledWith(expect.stringContaining("EXPO_PUBLIC_API_URL"));
});
