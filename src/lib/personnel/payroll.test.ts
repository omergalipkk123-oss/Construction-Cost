import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import {
  balance,
  cellLabel,
  dailyRate,
  earnings,
  monthRange,
  shiftMonth,
} from "./payroll";

const d = (v: number) => new Decimal(v);
const day = (s: string) => new Date(`${s}T00:00:00Z`);

describe("personel ücreti", () => {
  it("yevmiye ve aylık maaşın günlüğü", () => {
    expect(dailyRate("DAILY", d(1500)).toString()).toBe("1500");
    expect(dailyRate("MONTHLY", d(36000)).toString()).toBe("1200");
  });

  it("puantajdan hakediş (gün + mesai) ve kalan", () => {
    const e = earnings(
      { wageType: "DAILY", wage: d(1500), overtimeRate: d(250) },
      [
        { date: day("2027-01-04"), days: d(1), overtimeHours: d(2) },
        { date: day("2027-01-05"), days: d(0.5), overtimeHours: d(0) },
        { date: day("2027-01-06"), days: d(0), overtimeHours: d(0) },
      ],
    );
    expect(e.days.toString()).toBe("1.5");
    expect(e.wagePart.toString()).toBe("2250");
    expect(e.overtimePart.toString()).toBe("500");
    expect(e.earned.toString()).toBe("2750");
    expect(balance(e.earned, d(1000)).toString()).toBe("1750");
    const noOt = earnings(
      { wageType: "MONTHLY", wage: d(30000), overtimeRate: null },
      [{ date: day("2027-01-04"), days: d(1), overtimeHours: d(3) }],
    );
    expect(noOt.earned.toString()).toBe("1000");
  });

  it("ay aralığı ve hücre", () => {
    const r = monthRange("2027-02");
    expect(r.daysInMonth).toBe(28);
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(cellLabel(d(1))).toBe("✓");
    expect(cellLabel(d(0.5))).toBe("½");
    expect(cellLabel(d(0))).toBe("–");
    expect(cellLabel(null)).toBe("");
  });
});
