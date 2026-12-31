import type { DayOverride, PayRate, WorkDay } from "./types";

const DB_NAME = "workpay-local";
const DB_VERSION = 3;
const STORE_NAMES = ["rates", "workDays", "dayOverrides", "backups"] as const;

export interface WorkPayBackup {
  app: "WorkPay";
  schemaVersion: 1;
  exportedAt: string;
  data: { rates: PayRate[]; workDays: WorkDay[]; dayOverrides: DayOverride[] };
}
interface SafetySnapshot {
  id: string;
  createdAt: string;
  reason: "before-restore";
  backup: WorkPayBackup;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("rates")) db.createObjectStore("rates", { keyPath: "id" });
      if (!db.objectStoreNames.contains("workDays")) {
        const store = db.createObjectStore("workDays", { keyPath: "id" });
        store.createIndex("date", "date", { unique: true });
      }
      if (!db.objectStoreNames.contains("dayOverrides")) db.createObjectStore("dayOverrides", { keyPath: "date" });
      if (!db.objectStoreNames.contains("backups")) db.createObjectStore("backups", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function all<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => { resolve(request.result as T[]); db.close(); };
    request.onerror = () => { reject(request.error); db.close(); };
  });
}

async function put<T>(storeName: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
  });
}

export async function loadRates(): Promise<PayRate[]> {
  const rates = await all<PayRate>("rates");
  if (rates.length) return rates.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const initial: PayRate = {
    id: crypto.randomUUID(), effectiveFrom: "1970-01-01",
    workdayRateCents: 0, specialRateCents: 0, createdAt: new Date().toISOString(),
  };
  await put("rates", initial);
  return [initial];
}
export async function saveRate(rate: PayRate): Promise<void> { await put("rates", rate); }
export async function loadWorkDays(): Promise<WorkDay[]> {
  return (await all<WorkDay>("workDays")).sort((a, b) => b.date.localeCompare(a.date));
}
export async function saveWorkDay(day: WorkDay): Promise<void> { await put("workDays", day); }
export async function loadDayOverrides(): Promise<DayOverride[]> { return all<DayOverride>("dayOverrides"); }
export async function saveDayOverride(value: DayOverride): Promise<void> { await put("dayOverrides", value); }

export async function deleteDayOverride(date: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("dayOverrides", "readwrite");
    tx.objectStore("dayOverrides").delete(date);
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
  });
}
export async function deleteWorkDay(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workDays", "readwrite");
    tx.objectStore("workDays").delete(id);
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
  });
}

export async function exportBackup(): Promise<WorkPayBackup> {
  const [rates, workDays, dayOverrides] = await Promise.all([
    all<PayRate>("rates"), all<WorkDay>("workDays"), all<DayOverride>("dayOverrides"),
  ]);
  return {
    app: "WorkPay",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: { rates, workDays, dayOverrides },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function validateBackup(value: unknown): value is WorkPayBackup {
  if (!isRecord(value) || value.app !== "WorkPay" || value.schemaVersion !== 1 || !isRecord(value.data)) return false;
  const { rates, workDays, dayOverrides } = value.data;
  if (!Array.isArray(rates) || !Array.isArray(workDays) || !Array.isArray(dayOverrides)) return false;
  const validRates = rates.every((r) => isRecord(r) && typeof r.id === "string" &&
    typeof r.effectiveFrom === "string" && Number.isInteger(r.workdayRateCents) &&
    Number.isInteger(r.specialRateCents) && typeof r.createdAt === "string");
  const validDays = workDays.every((d) => isRecord(d) && typeof d.id === "string" &&
    typeof d.date === "string" && typeof d.startTime === "string" && typeof d.endTime === "string" &&
    Number.isInteger(d.durationMinutes) && (d.dayType === "workday" || d.dayType === "special") &&
    Number.isInteger(d.appliedRateCents) && Number.isInteger(d.earningsCents));
  const validOverrides = dayOverrides.every((o) => isRecord(o) && typeof o.date === "string" &&
    (o.dayType === "workday" || o.dayType === "special") && typeof o.updatedAt === "string");
  return validRates && validDays && validOverrides;
}

export async function restoreBackup(input: unknown): Promise<void> {
  if (!validateBackup(input)) throw new Error("Файл не является корректной резервной копией WorkPay.");
  const current = await exportBackup();
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([...STORE_NAMES], "readwrite");
    const safety: SafetySnapshot = {
      id: crypto.randomUUID(), createdAt: new Date().toISOString(),
      reason: "before-restore", backup: current,
    };
    tx.objectStore("backups").put(safety);
    const ratesStore = tx.objectStore("rates");
    const daysStore = tx.objectStore("workDays");
    const overridesStore = tx.objectStore("dayOverrides");
    ratesStore.clear();
    daysStore.clear();
    overridesStore.clear();
    input.data.rates.forEach((item) => ratesStore.put(item));
    input.data.workDays.forEach((item) => daysStore.put(item));
    input.data.dayOverrides.forEach((item) => overridesStore.put(item));
    tx.oncomplete = () => { resolve(); db.close(); };
    tx.onerror = () => { reject(tx.error); db.close(); };
    tx.onabort = () => { reject(tx.error ?? new Error("Восстановление отменено.")); db.close(); };
  });
}