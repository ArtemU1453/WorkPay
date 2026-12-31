import { describe, expect, it } from "vitest";
import {
  calculateEarningsCents,
  durationMinutes,
  hourlyRateCents,
  rateForDate,
} from "./calculations";
import type { PayRate } from "./types";

const rates: PayRate[] = [
  { id: "base", effectiveFrom: "1970-01-01", workdayRateCents: 1500, specialRateCents: 2200, createdAt: "2026-01-01T00:00:00.000Z" },
  { id: "summer", effectiveFrom: "2026-06-01", workdayRateCents: 1800, specialRateCents: 2600, createdAt: "2026-05-20T00:00:00.000Z" },
];

describe("durationMinutes", () => {
  it("calculates a same-day shift", () => {
    expect(durationMinutes("08:15", "17:45")).toBe(570);
  });

  it("rejects equal and overnight times", () => {
    expect(() => durationMinutes("08:00", "08:00")).toThrow();
    expect(() => durationMinutes("22:00", "06:00")).toThrow();
  });

  it("rejects malformed time values", () => {
    expect(() => durationMinutes("eight", "17:00")).toThrow();
  });
});

describe("historical hourly rates", () => {
  it("selects the latest rate effective on the requested date", () => {
    expect(rateForDate(rates, "2026-05-31")?.id).toBe("base");
    expect(rateForDate(rates, "2026-06-01")?.id).toBe("summer");
  });

  it("returns no rate before the first effective date", () => {
    expect(rateForDate(rates, "1969-12-31")).toBeUndefined();
  });

  it("selects the correct tariff for each day type", () => {
    expect(hourlyRateCents(rates[0], "workday")).toBe(1500);
    expect(hourlyRateCents(rates[0], "special")).toBe(2200);
  });
});

describe("calculateEarningsCents", () => {
  it("calculates earnings in cents", () => {
    expect(calculateEarningsCents(480, 2500)).toBe(20000);
  });

  it("rounds each shift to the nearest kopeck", () => {
    expect(calculateEarningsCents(1, 100)).toBe(2);
  });
});
