import {
  formatChange,
  formatCurrent,
  formatDuration,
  formatEnergy,
  formatFrequency,
  formatMoney,
  formatPower,
  formatTemperature,
  formatVoltage,
  joinQuantity,
} from "./numbers";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

test.each([
  [3.42, "3,42 kW"],
  [0, "0,00 kW"],
  [null, "—"],
])("power %p", (kw, expected) => {
  expect(joinQuantity(formatPower(kw))).toBe(expected);
});

test.each([
  [0, "0,0 kWh"],
  [18.6, "18,6 kWh"],
  [99.94, "99,9 kWh"],
  [99.96, "100 kWh"],
  [512.4, "512 kWh"],
  [5852, "5.852 kWh"],
  [9999.4, "9.999 kWh"],
  [9999.6, "10,0 MWh"],
  [12314.6, "12,3 MWh"],
  [null, "—"],
])("energy %p", (kwh, expected) => {
  expect(joinQuantity(formatEnergy(kwh))).toBe(expected);
});

test("money has cents only when asked", () => {
  expect(joinQuantity(formatMoney(486.4))).toBe("R$ 486");
  expect(joinQuantity(formatMoney(1486.4))).toBe("R$ 1.486");
  expect(joinQuantity(formatMoney(17.67, { cents: true }))).toBe("R$ 17,67");
  expect(joinQuantity(formatMoney(null))).toBe("—");
});

test("missing numbers have no unit", () => {
  expect(formatEnergy(null)).toEqual({ value: "—", unit: "" });
});

test.each([
  [0.08, "+8%"],
  [-0.3, "−30%"],
  [0.001, "0%"],
  [-0.001, "0%"],
  [null, null],
])("change %p", (ratio, expected) => {
  expect(formatChange(ratio)).toBe(expected);
});

test("measurements", () => {
  expect(joinQuantity(formatVoltage(312.4))).toBe("312 V");
  expect(joinQuantity(formatCurrent(5.72))).toBe("5,7 A");
  expect(joinQuantity(formatFrequency(60))).toBe("60,0 Hz");
  expect(joinQuantity(formatTemperature(45.6))).toBe("46 °C");
});

test.each([
  [20_000, "1 min"],
  [25 * MINUTE, "25 min"],
  [HOUR, "1 h"],
  [72 * MINUTE, "1 h 12 min"],
  [130 * MINUTE, "2 h 10 min"],
  [26 * HOUR, "1 dia"],
  [49 * HOUR, "2 dias"],
])("duration %p", (ms, expected) => {
  expect(formatDuration(ms)).toBe(expected);
});
