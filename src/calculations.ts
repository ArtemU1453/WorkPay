import type { DayType, PayRate } from "./types";

export function durationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) throw new Error("Укажи корректное время.");
  const from = sh * 60 + sm;
  const to = eh * 60 + em;
  if (to <= from) throw new Error("Окончание смены должно быть позже начала. Ночные смены не поддерживаются.");
  return to - from;
}

export function rateForDate(rates: PayRate[], date: string, dayType: DayType): PayRate | undefined {
  return [...rates]
    .filter((rate) => rate.effectiveFrom <= date)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
}

export function hourlyRateCents(rate: PayRate, dayType: DayType): number {
  return dayType === "workday" ? rate.workdayRateCents : rate.specialRateCents;
}

export function calculateEarningsCents(minutes: number, hourlyCents: number): number {
  return Math.round((minutes * hourlyCents) / 60);
}

export function inferDayType(date: string): DayType {
  const day = new Date(`${date}T12:00:00`).getDay();
  return day === 0 || day === 6 ? "special" : "workday";
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100) + " Br";
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}

export function monthLabel(date: Date): string {
  return new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" }).format(date);
}

export function dateLabel(date: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "long", day: "numeric", month: "long",
  }).format(new Date(`${date}T12:00:00`));
}