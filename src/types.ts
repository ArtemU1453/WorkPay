export type DayType = "workday" | "special";

export interface PayRate {
  id: string;
  effectiveFrom: string;
  workdayRateCents: number;
  specialRateCents: number;
  createdAt: string;
}

export interface WorkDay {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  dayType: DayType;
  appliedRateCents: number;
  earningsCents: number;
  payRateId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarDay {
  date: string;
  dayType: DayType;
  label?: string;
  source: "production" | "manual";
}