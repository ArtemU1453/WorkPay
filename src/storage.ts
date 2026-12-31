import type { DayOverride, PayRate, WorkDay } from "./types";

const DB_NAME = "workpay-local";
const DB_VERSION = 2;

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
      if (!db.objectStoreNames.contains("dayOverrides")) {
        db.createObjectStore("dayOverrides", { keyPath: "date" });
      }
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