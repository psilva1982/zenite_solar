import { formatLongDay, formatMoment, formatShortDay, monthName, plantToday, readPlantTime } from "./plant-time";

// The script `test` runs this file with the device in UTC and in Tokyo.

test("reads the clock of the plant, not the one of the device", () => {
  expect(readPlantTime("2026-12-29T23:30:00-03:00")).toEqual({
    date: "2026-12-29",
    time: "23:30",
    epochMs: Date.UTC(2026, 11, 30, 2, 30),
    offsetMinutes: -180,
  });
  expect(readPlantTime("2026-12-29T02:30:15.25Z")).toMatchObject({ date: "2026-12-29", time: "02:30", offsetMinutes: 0 });
  expect(readPlantTime("2026-12-29T02:30:00+05:30").offsetMinutes).toBe(330);
});

test("refuses what is not an instant", () => {
  expect(() => readPlantTime("2026-12-29")).toThrow(RangeError);
});

test("today is the day of the plant", () => {
  const reference = "2026-12-29T18:42:00-03:00";
  expect(plantToday(new Date("2026-12-30T02:59:00Z"), reference)).toBe("2026-12-29");
  expect(plantToday(new Date("2026-12-30T03:00:00Z"), reference)).toBe("2026-12-30");
});

test("a moment of another day says the day", () => {
  const now = new Date("2026-12-29T13:53:00-03:00");
  expect(formatMoment("2026-12-29T13:41:00-03:00", now)).toBe("13:41");
  expect(formatMoment("2026-12-28T13:41:00-03:00", now)).toBe("28 dez, 13:41");
});

test("days in Portuguese", () => {
  expect(formatShortDay("2026-12-14")).toBe("14 dez");
  expect(formatShortDay("2026-03-01")).toBe("1 mar");
  expect(formatLongDay("2026-12-29")).toBe("Terça, 29 de dezembro de 2026");
  expect(formatLongDay("2026-08-01")).toBe("Sábado, 1 de agosto de 2026");
  expect(monthName("2026-12-14")).toBe("dezembro");
  expect(monthName("2026-03")).toBe("março");
});
