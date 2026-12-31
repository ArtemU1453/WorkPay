import { describe, expect, it } from "vitest";
import { validateBackup, type WorkPayBackup } from "./storage";

const validBackup: WorkPayBackup = {
  app: "WorkPay",
  schemaVersion: 1,
  exportedAt: "2026-12-31T12:00:00.000Z",
  data: {
    rates: [{
      id: "rate-1",
      effectiveFrom: "2026-01-01",
      workdayRateCents: 1500,
      specialRateCents: 2200,
      createdAt: "2026-01-01T00:00:00.000Z",
    }],
    workDays: [{
      id: "day-1",
      date: "2026-12-30",
      startTime: "08:00",
      endTime: "17:00",
      durationMinutes: 540,
      dayType: "workday",
      appliedRateCents: 1500,
      earningsCents: 13500,
      payRateId: "rate-1",
      createdAt: "2026-12-30T08:00:00.000Z",
      updatedAt: "2026-12-30T17:00:00.000Z",
    }],
    dayOverrides: [{
      date: "2026-12-26",
      dayType: "workday",
      note: "Работал",
      updatedAt: "2026-12-26T08:00:00.000Z",
    }],
  },
};

describe("validateBackup", () => {
  it("accepts a valid WorkPay backup", () => {
    expect(validateBackup(validBackup)).toBe(true);
  });

  it("rejects another application's backup", () => {
    expect(validateBackup({ ...validBackup, app: "Other" })).toBe(false);
  });

  it("rejects an unsupported schema version", () => {
    expect(validateBackup({ ...validBackup, schemaVersion: 2 })).toBe(false);
  });

  it("rejects malformed shift records", () => {
    const invalid = {
      ...validBackup,
      data: {
        ...validBackup.data,
        workDays: [{ ...validBackup.data.workDays[0], dayType: "holiday" }],
      },
    };
    expect(validateBackup(invalid)).toBe(false);
  });

  it("rejects non-array backup collections", () => {
    expect(validateBackup({ ...validBackup, data: { ...validBackup.data, rates: null } })).toBe(false);
  });
});
