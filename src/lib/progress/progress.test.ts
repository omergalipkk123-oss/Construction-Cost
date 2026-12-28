import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { DEFAULT_STAGES, overallProgress, plannedOverall, plannedStagePercent, progressHistory, stageState, weightWarning } from "./progress";

const d = (v: number | string) => new Decimal(v);
const day = (s: string) => new Date(`${s}T00:00:00Z`);

describe("şantiye ilerlemesi", () => {
  it("varsayılan aşamaların ağırlık toplamı 100", () => {
    expect(DEFAULT_STAGES.reduce((s, x) => s + x.weight, 0)).toBe(100);
    expect(weightWarning(DEFAULT_STAGES.map((s) => ({ weight: d(s.weight) })))).toBeNull();
  });

  it("genel ilerleme ağırlıklı ortalamadır", () => {
    const o = overallProgress([
      { weight: d(30), percent: d(100) },
      { weight: d(50), percent: d(40) },
      { weight: d(20), percent: d(0) },
    ]);
    expect(o.toString()).toBe("50");
    expect(overallProgress([]).toString()).toBe("0");
    // ağırlık toplamı 100 değilse oranlanır
    expect(overallProgress([{ weight: d(2), percent: d(100) }, { weight: d(2), percent: d(0) }]).toString()).toBe("50");
    expect(weightWarning([{ weight: d(2) }, { weight: d(2) }])).toMatch(/toplamı 4/);
  });

  it("plana göre beklenen yüzde ve durum", () => {
    const stage = { plannedStart: day("2026-01-01"), plannedEnd: day("2026-01-11") };
    expect(plannedStagePercent(stage, day("2025-12-31"))?.toString()).toBe("0");
    expect(plannedStagePercent(stage, day("2026-01-06"))?.toString()).toBe("50");
    expect(plannedStagePercent(stage, day("2026-02-01"))?.toString()).toBe("100");
    expect(plannedStagePercent({ plannedStart: null, plannedEnd: null }, day("2026-01-06"))).toBeNull();
    expect(stageState({ ...stage, percent: d(100) }, day("2026-03-01"))).toBe("DONE");
    expect(stageState({ ...stage, percent: d(80) }, day("2026-03-01"))).toBe("LATE");
    expect(stageState({ ...stage, percent: d(20) }, day("2026-01-06"))).toBe("BEHIND");
    expect(stageState({ ...stage, percent: d(45) }, day("2026-01-06"))).toBe("IN_PROGRESS");
    expect(stageState({ plannedStart: null, plannedEnd: null, percent: d(0) }, day("2026-01-06"))).toBe("NOT_STARTED");
    const cmp = plannedOverall(
      [
        { weight: d(30), percent: d(20), ...stage },
        { weight: d(70), percent: d(100), plannedStart: null, plannedEnd: null },
      ],
      day("2026-01-06"),
    );
    expect([cmp?.planned.toString(), cmp?.actual.toString(), cmp?.coverage.toString()]).toEqual(["50", "20", "30"]);
    expect(plannedOverall([{ weight: d(1), percent: d(0), plannedStart: null, plannedEnd: null }], day("2026-01-06"))).toBeNull();
  });

  it("geçmiş: güncellemeler tarih sırasıyla, aynı gün tek nokta", () => {
    const stages = [
      { id: "a", weight: d(40) },
      { id: "b", weight: d(60) },
    ];
    const h = progressHistory(stages, [
      { stageId: "b", date: day("2026-02-01"), percent: d(50) },
      { stageId: "a", date: day("2026-01-01"), percent: d(100) },
      { stageId: "b", date: day("2026-02-01"), percent: d(60), createdAt: new Date("2026-02-01T10:00:00Z") },
      { stageId: "x", date: day("2026-03-01"), percent: d(100) },
    ]);
    expect(h.map((p) => [p.date.toISOString().slice(0, 10), p.overall.toString()])).toEqual([
      ["2026-01-01", "40"],
      ["2026-02-01", "76"],
    ]);
  });
});
