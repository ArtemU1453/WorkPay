import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight, CirclePlus,
  Clock3, House, Settings2, Wallet, X, Pencil, Trash2, Download, ShieldCheck,
} from "lucide-react";
import type { DayType, PayRate, WorkDay } from "./types";
import {
  calculateEarningsCents, durationMinutes, formatDuration,
  formatMoney, hourlyRateCents, inferDayType, monthLabel, rateForDate,
} from "./calculations";
import { deleteWorkDay, loadRates, loadWorkDays, saveRate, saveWorkDay } from "./storage";

type Tab = "home" | "timesheet" | "stats" | "settings";
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
};
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`;

function App() {
  const [tab, setTab] = useState<Tab>("home");
  const [rates, setRates] = useState<PayRate[]>([]);
  const [days, setDays] = useState<WorkDay[]>([]);
  const [ready, setReady] = useState(false);
  const [month, setMonth] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<WorkDay | null>(null);
  const [error, setError] = useState("");
  const [date, setDate] = useState(today());
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("17:00");
  const [dayType, setDayType] = useState<DayType>(inferDayType(today()));
  const [workRate, setWorkRate] = useState("0.00");
  const [specialRate, setSpecialRate] = useState("0.00");
  const [effectiveFrom, setEffectiveFrom] = useState(today());

  useEffect(() => {
    Promise.all([loadRates(), loadWorkDays()]).then(([r, d]) => {
      setRates(r);
      setDays(d);
      const latest = [...r].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
      if (latest) {
        setWorkRate((latest.workdayRateCents / 100).toFixed(2));
        setSpecialRate((latest.specialRateCents / 100).toFixed(2));
      }
      setReady(true);
    }).catch(() => setError("Не удалось открыть локальную базу данных."));
  }, []);

  const currentMonthDays = days.filter((d) => d.date.startsWith(monthKey(month)));
  const totalMonthCents = currentMonthDays.reduce((sum, d) => sum + d.earningsCents, 0);
  const totalMonthMinutes = currentMonthDays.reduce((sum, d) => sum + d.durationMinutes, 0);
  const totalAllCents = days.reduce((sum, d) => sum + d.earningsCents, 0);
  const totalAllMinutes = days.reduce((sum, d) => sum + d.durationMinutes, 0);

  function openNew(selectedDate = today()) {
    setEditing(null); setDate(selectedDate);
    setStart("08:00"); setEnd("17:00");
    setDayType(inferDayType(selectedDate));
    setError(""); setEditorOpen(true);
  }

  function openEdit(day: WorkDay) {
    setEditing(day); setDate(day.date); setStart(day.startTime); setEnd(day.endTime);
    setDayType(day.dayType); setError(""); setEditorOpen(true);
  }

  async function submitDay() {
    try {
      const minutes = durationMinutes(start, end);
      if (days.some((d) => d.date === date && d.id !== editing?.id)) {
        setError("На эту дату уже есть смена. Открой её из табеля для редактирования."); return;
      }
      const keepOriginalRate = Boolean(editing && editing.date === date && editing.dayType === dayType);
      const rate = keepOriginalRate ? undefined : rateForDate(rates, date);
      if (!keepOriginalRate && !rate) { setError("Для этой даты нет настроенного тарифа."); return; }
      const rateCents = keepOriginalRate ? editing!.appliedRateCents : hourlyRateCents(rate!, dayType);
      const earningsCents = calculateEarningsCents(minutes, rateCents);
      const record: WorkDay = {
        id: editing?.id ?? crypto.randomUUID(), date, startTime: start, endTime: end,
        durationMinutes: minutes, dayType, appliedRateCents: rateCents, earningsCents,
        payRateId: keepOriginalRate ? editing!.payRateId : rate!.id,
        createdAt: editing?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await saveWorkDay(record);
      setDays((old) => [record, ...old.filter((d) => d.id !== record.id)].sort((a, b) => b.date.localeCompare(a.date)));
      setEditorOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить смену.");
    }
  }

  async function submitRate() {
    const work = Math.round(Number(workRate.replace(",", ".")) * 100);
    const special = Math.round(Number(specialRate.replace(",", ".")) * 100);
    if (!effectiveFrom || !Number.isFinite(work) || !Number.isFinite(special) || work < 0 || special < 0) {
      setError("Укажи дату и корректные тарифы."); return;
    }
    if (rates.some((r) => r.effectiveFrom === effectiveFrom)) {
      setError("На эту дату уже существует версия тарифов."); return;
    }
    const version: PayRate = {
      id: crypto.randomUUID(), effectiveFrom, workdayRateCents: work,
      specialRateCents: special, createdAt: new Date().toISOString(),
    };
    await saveRate(version);
    setRates((old) => [...old, version].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)));
    setError("");
  }

  const nav = [
    { id: "home" as const, label: "Главная", icon: House },
    { id: "timesheet" as const, label: "Табель", icon: CalendarDays },
    { id: "stats" as const, label: "Статистика", icon: ChartNoAxesCombined },
    { id: "settings" as const, label: "Настройки", icon: Settings2 },
  ];
  const activeTitle = nav.find((n) => n.id === tab)?.label ?? "WorkPay";

  if (!ready) return <main className="loading"><div className="brand-mark">W</div><span>Открываем WorkPay…</span>{error && <p className="error">{error}</p>}</main>;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark">W</div><span>WorkPay</span></div>
        <span className="topbar-context">{activeTitle}</span>
      </header>
      <main className="content">
        {tab === "home" && <>
          <div className="eyebrow">{new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" }).format(new Date())}</div>
          <section className="hero-card">
            <div className="hero-top"><span>Начислено в этом месяце</span><Wallet size={19}/></div>
            <div className="hero-amount">{formatMoney(totalMonthCents)}</div>
            <div className="hero-foot"><span>{formatDuration(totalMonthMinutes)} отработано</span><span>{currentMonthDays.length} смен</span></div>
          </section>
          <div className="section-heading"><h2>Быстрый обзор</h2><span>Текущий месяц</span></div>
          <div className="metric-grid">
            <div className="metric-card"><Clock3/><span>Рабочее время</span><strong>{formatDuration(totalMonthMinutes)}</strong></div>
            <div className="metric-card"><CalendarDays/><span>Рабочие смены</span><strong>{currentMonthDays.length}</strong></div>
          </div>
          <button className="primary-button add-main" onClick={() => openNew()}><CirclePlus size={19}/> Добавить рабочий день</button>
          <div className="section-heading"><h2>Последние смены</h2><button className="text-button" onClick={() => setTab("timesheet")}>Все смены</button></div>
          <div className="shift-list">{days.slice(0, 3).map((d) => <ShiftRow key={d.id} day={d} onClick={() => openEdit(d)}/>)}
            {days.length === 0 && <EmptyState text="Пока нет рабочих смен. Добавь первую запись."/>}</div>
          <div className="privacy-note"><ShieldCheck size={16}/> Данные хранятся на этом устройстве</div>
        </>}
        {tab === "timesheet" && <>
          <div className="month-switch"><button className="icon-button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth()-1, 1))}><ChevronLeft/></button><h1>{monthLabel(month)}</h1><button className="icon-button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth()+1, 1))}><ChevronRight/></button></div>
          <Calendar month={month} days={days} onSelect={openNew} onEdit={openEdit}/>
          <div className="month-summary"><div><span>Начислено</span><strong>{formatMoney(totalMonthCents)}</strong></div><div><span>Время</span><strong>{formatDuration(totalMonthMinutes)}</strong></div><div><span>Смен</span><strong>{currentMonthDays.length}</strong></div></div>
          <div className="section-heading"><h2>Смены за месяц</h2><span>{currentMonthDays.length}</span></div>
          <div className="shift-list">{currentMonthDays.map((d) => <ShiftRow key={d.id} day={d} onClick={() => openEdit(d)}/>)}{currentMonthDays.length === 0 && <EmptyState text="В этом месяце смен пока нет."/>}</div>
          <button className="primary-button add-main" onClick={() => openNew()}><CirclePlus size={19}/> Добавить рабочий день</button>
        </>}
        {tab === "stats" && <>
          <div className="eyebrow">Вся история WorkPay</div><h1 className="page-title">Статистика</h1>
          <section className="hero-card compact"><span>Всего начислено</span><div className="hero-amount">{formatMoney(totalAllCents)}</div><span>{formatDuration(totalAllMinutes)} · {days.length} смен</span></section>
          <div className="section-heading"><h2>По месяцам</h2><span>Начисления</span></div>
          <div className="stats-list">{Array.from(new Set(days.map((d) => d.date.slice(0, 7)))).sort().reverse().map((key) => {
            const rows = days.filter((d) => d.date.startsWith(key));
            const sum = rows.reduce((a, d) => a + d.earningsCents, 0);
            const mins = rows.reduce((a, d) => a + d.durationMinutes, 0);
            return <div className="stats-row" key={key}><div><strong>{monthLabel(new Date(key + "-15T12:00:00"))}</strong><span>{rows.length} смен · {formatDuration(mins)}</span></div><b>{formatMoney(sum)}</b></div>;
          })}{days.length === 0 && <EmptyState text="Статистика появится после первой смены."/>}</div>
        </>}
        {tab === "settings" && <>
          <div className="eyebrow">WorkPay</div><h1 className="page-title">Настройки</h1>
          <section className="settings-card"><div className="settings-title"><Wallet/><div><strong>Почасовые тарифы</strong><span>BYN · Br за час</span></div></div>
            <label>Рабочие дни, Br/ч<input inputMode="decimal" value={workRate} onChange={(e) => setWorkRate(e.target.value)}/></label>
            <label>Выходные и праздники, Br/ч<input inputMode="decimal" value={specialRate} onChange={(e) => setSpecialRate(e.target.value)}/></label>
            <label>Дата вступления в силу<input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)}/></label>
            <button className="primary-button" onClick={submitRate}>Сохранить новую версию тарифов</button>
            {error && <p className="error">{error}</p>}
          </section>
          <section className="settings-card"><div className="settings-title"><CalendarDays/><div><strong>Производственный календарь</strong><span>Беларусь · ручные корректировки</span></div></div><p className="muted">Календарные данные и переносы будут подключены отдельным этапом. Пока выходные определяются по субботам и воскресеньям; праздники можно будет отмечать вручную.</p></section>
          <section className="settings-card"><div className="settings-title"><Download/><div><strong>Данные</strong><span>Локальное хранение</span></div></div><p className="muted">Экспорт и восстановление резервной копии добавим следующим этапом.</p></section>
          <section className="settings-card"><div className="settings-title"><ShieldCheck/><div><strong>История тарифов</strong><span>Старые версии не удаляются</span></div></div>
            {[...rates].sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)).map((r)=><div className="rate-history" key={r.id}><span>С {new Date(r.effectiveFrom+"T12:00:00").toLocaleDateString("ru-RU")}</span><b>{formatMoney(r.workdayRateCents)} / {formatMoney(r.specialRateCents)}</b></div>)}
          </section>
        </>}
      </main>
      <nav className="bottom-nav">{nav.map((item) => {const Icon = item.icon;return <button key={item.id} className={tab===item.id?"nav-item active":"nav-item"} onClick={() => setTab(item.id)}><Icon size={20}/><span>{item.label}</span></button>;})}</nav>
      {editorOpen && <div className="modal-backdrop" onMouseDown={(e) => {if(e.target===e.currentTarget)setEditorOpen(false);}}>
        <section className="editor-sheet"><div className="sheet-handle"/><div className="sheet-heading"><div><span className="eyebrow">{editing?"Редактирование":"Новая запись"}</span><h2>Рабочий день</h2></div><button className="icon-button" onClick={() => setEditorOpen(false)}><X/></button></div>
          <label>Дата<input type="date" value={date} onChange={(e) => {setDate(e.target.value);if(!editing)setDayType(inferDayType(e.target.value));}}/></label>
          <div className="form-grid"><label>Начало<input type="time" value={start} onChange={(e)=>setStart(e.target.value)}/></label><label>Окончание<input type="time" value={end} onChange={(e)=>setEnd(e.target.value)}/></label></div>
          <label>Тип дня<select value={dayType} onChange={(e)=>setDayType(e.target.value as DayType)}><option value="workday">Рабочий день</option><option value="special">Выходной / праздник</option></select></label>
          <div className="preview-box"><span>Предварительное начисление</span><strong>{(() => {try {const mins=durationMinutes(start,end);const keep=Boolean(editing&&editing.date===date&&editing.dayType===dayType);const rate=keep?undefined:rateForDate(rates,date);const cents=keep?editing!.appliedRateCents:rate?hourlyRateCents(rate,dayType):null;return cents===null?"Нет тарифа":formatMoney(calculateEarningsCents(mins,cents));}catch{return "—";}})()}</strong></div>
          {error && <p className="error">{error}</p>}
          <button className="primary-button" onClick={submitDay}>{editing?"Сохранить изменения":"Сохранить рабочий день"}</button>
          {editing && <button className="danger-button" onClick={async()=>{if(confirm("Удалить эту рабочую смену?")){await deleteWorkDay(editing.id);setDays((old)=>old.filter((d)=>d.id!==editing.id));setEditorOpen(false);}}}><Trash2 size={16}/> Удалить смену</button>}
        </section>
      </div>}
    </div>
  );
}

function ShiftRow({day,onClick}:{day:WorkDay;onClick:()=>void}) {
  return <button className="shift-row" onClick={onClick}><div className="shift-date"><strong>{new Date(day.date+"T12:00:00").getDate()}</strong><span>{new Intl.DateTimeFormat("ru-RU",{month:"short"}).format(new Date(day.date+"T12:00:00"))}</span></div><div className="shift-info"><strong>{day.startTime}–{day.endTime}</strong><span>{day.dayType==="workday"?"Рабочий день":"Выходной / праздник"} · {formatDuration(day.durationMinutes)}</span></div><b>{formatMoney(day.earningsCents)}</b><Pencil size={15} className="edit-icon"/></button>;
}

function Calendar({month,days,onSelect,onEdit}:{month:Date;days:WorkDay[];onSelect:(date:string)=>void;onEdit:(day:WorkDay)=>void}) {
  const first = new Date(month.getFullYear(),month.getMonth(),1);
  const offset = (first.getDay()+6)%7;
  const count = new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const cells = [...Array(offset).fill(null),...Array.from({length:count},(_,i)=>i+1)];
  while(cells.length%7)cells.push(null);
  const map = new Map(days.map((d)=>[d.date,d]));
  return <section className="calendar-card"><div className="calendar-grid weekdays">{["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map((d)=><span key={d}>{d}</span>)}</div><div className="calendar-grid">{cells.map((day,i)=>{if(!day)return <span key={"blank"+i}/>;const dateKey=`${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;const entry=map.get(dateKey);const type=entry?.dayType??inferDayType(dateKey);return <button key={dateKey} className={`calendar-day ${entry?"has-entry":type==="special"?"is-weekend":""}`} onClick={()=>entry?onEdit(entry):onSelect(dateKey)}><span>{day}</span>{entry&&<i/>}</button>;})}</div></section>;
}

function EmptyState({text}:{text:string}) {return <div className="empty-state">{text}</div>;}

export default App;