// Personel ücreti: puantajdan hakediş, ödemelerle kalan borç (saf modül).
import Decimal from "decimal.js";

export type WageType = "DAILY" | "MONTHLY";

/** Aylık maaş 30 gün üzerinden günlüğe çevrilir. */
export const MONTH_DAYS = 30;

export function dailyRate(wageType: WageType, wage: Decimal): Decimal {
  return wageType === "DAILY" ? wage : wage.div(MONTH_DAYS);
}

export type AttendanceLike = {
  date: Date;
  days: Decimal;
  overtimeHours: Decimal;
};
export type EmployeeLike = {
  wageType: WageType;
  wage: Decimal;
  overtimeRate: Decimal | null;
};

/** Puantajdaki gün ve mesaiden hakediş (TL, kuruşa yuvarlı). */
export function earnings(
  employee: EmployeeLike,
  attendances: AttendanceLike[],
) {
  const days = attendances.reduce((s, a) => s.plus(a.days), new Decimal(0));
  const overtime = attendances.reduce(
    (s, a) => s.plus(a.overtimeHours),
    new Decimal(0),
  );
  const wagePart = days.times(dailyRate(employee.wageType, employee.wage));
  const overtimePart = employee.overtimeRate
    ? overtime.times(employee.overtimeRate)
    : new Decimal(0);
  return {
    days,
    overtime,
    wagePart: wagePart.toDecimalPlaces(2),
    overtimePart: overtimePart.toDecimalPlaces(2),
    earned: wagePart.plus(overtimePart).toDecimalPlaces(2),
  };
}

/** Kalan: hakediş − ödenen (artı: çalışana borcumuz, eksi: fazla ödenmiş / avans). */
export function balance(earned: Decimal, paid: Decimal) {
  return earned.minus(paid);
}

export const monthKey = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/** "2027-01" → ayın ilk günü ve sonraki ayın ilk günü (UTC) */
export function monthRange(key: string): {
  start: Date;
  end: Date;
  daysInMonth: number;
} {
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  const now = new Date();
  const y = m ? Number(m[1]) : now.getUTCFullYear();
  const mo = m ? Number(m[2]) - 1 : now.getUTCMonth();
  const start = new Date(Date.UTC(y, mo, 1));
  const end = new Date(Date.UTC(y, mo + 1, 1));
  return {
    start,
    end,
    daysInMonth: Math.round((end.getTime() - start.getTime()) / 86_400_000),
  };
}

export function shiftMonth(key: string, delta: number): string {
  const { start } = monthRange(key);
  return monthKey(
    new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + delta, 1)),
  );
}

/** Puantaj hücresi gösterimi: 1 → "✓", 0,5 → "½", 0 → "–" */
export function cellLabel(days: Decimal | null | undefined): string {
  if (!days) return "";
  if (days.eq(1)) return "✓";
  if (days.eq(0.5)) return "½";
  if (days.isZero()) return "–";
  return days.toString().replace(".", ",");
}

export const PAYMENT_TYPE_LABELS = {
  ADVANCE: "Avans",
  SALARY: "Maaş / yevmiye",
  OTHER: "Prim / diğer",
} as const;
