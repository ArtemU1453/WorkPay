# WorkPay

Mobile-first personal work-time and earnings tracker.

## Product decisions

- Primary currency: BYN (displayed as Br).
- Local-first storage; no cloud sync required.
- Belarus production calendar is the default day-type reference, with per-date manual overrides.
- Two manually maintained hourly rates: regular workdays and weekends/holidays.
- Rate changes always have an effective date; historical shifts retain their applied rate and earnings.
- Manual day shifts only; no breaks and no overnight shifts.
- Each shift is rounded to two decimal places; period totals sum stored rounded shift earnings.

The first implementation is a mobile-first installable web app.