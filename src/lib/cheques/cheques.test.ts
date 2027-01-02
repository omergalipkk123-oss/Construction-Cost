import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import {
  chequeSummary,
  dueCalendar,
  dueState,
  isOpen,
  nextStatuses,
} from "./cheques";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const d = (v: number) => new Decimal(v);
const today = day("2027-01-10");

describe("çek / senet", () => {
  it("durum geçişleri ve açık durumlar", () => {
    expect(nextStatuses("RECEIVED", "PORTFOLIO")).toContain("ENDORSED");
    expect(nextStatuses("GIVEN", "PORTFOLIO")).toEqual([
      "CLEARED",
      "BOUNCED",
      "CANCELLED",
    ]);
    expect(nextStatuses("RECEIVED", "CLEARED")).toEqual(["PORTFOLIO"]);
    expect(isOpen("RECEIVED", "DEPOSITED")).toBe(true);
    expect(isOpen("RECEIVED", "ENDORSED")).toBe(false);
    expect(isOpen("GIVEN", "CLEARED")).toBe(false);
  });

  it("vade durumu", () => {
    expect(dueState(day("2027-01-09"), today)).toBe("OVERDUE");
    expect(dueState(today, today)).toBe("TODAY");
    expect(dueState(day("2027-01-15"), today)).toBe("SOON");
    expect(dueState(day("2027-02-15"), today)).toBe("LATER");
  });

  it("özet ve vade takvimi", () => {
    const list = [
      {
        direction: "RECEIVED" as const,
        status: "PORTFOLIO" as const,
        dueDate: day("2027-01-05"),
        amountTry: d(100_000),
      },
      {
        direction: "RECEIVED" as const,
        status: "DEPOSITED" as const,
        dueDate: day("2027-01-25"),
        amountTry: d(50_000),
      },
      {
        direction: "RECEIVED" as const,
        status: "CLEARED" as const,
        dueDate: day("2027-01-02"),
        amountTry: d(999),
      },
      {
        direction: "GIVEN" as const,
        status: "PORTFOLIO" as const,
        dueDate: day("2027-02-20"),
        amountTry: d(80_000),
      },
      {
        direction: "GIVEN" as const,
        status: "PORTFOLIO" as const,
        dueDate: day("2027-09-01"),
        amountTry: d(10_000),
      },
      {
        direction: "GIVEN" as const,
        status: "PORTFOLIO" as const,
        dueDate: day("2027-03-01"),
        amountTry: null,
      },
    ];
    const s = chequeSummary(list, today);
    expect(s.receivedOpen.toString()).toBe("150000");
    expect(s.overdueReceived.toString()).toBe("100000");
    expect(s.next30In.toString()).toBe("50000");
    expect(s.givenOpen.toString()).toBe("90000");
    expect(s.missingRate).toBe(1);
    const cal = dueCalendar(list, today);
    expect(cal.rows[0].incoming.toString()).toBe("150000");
    expect(cal.rows[1].outgoing.toString()).toBe("80000");
    expect(cal.rows[1].net.toString()).toBe("-80000");
    expect(cal.later.outgoing.toString()).toBe("10000");
  });
});
