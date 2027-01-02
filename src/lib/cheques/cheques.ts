// Çek / senet portföyü: durum geçişleri, vade durumu ve özetler (saf modül).
import Decimal from "decimal.js";

export type Direction = "RECEIVED" | "GIVEN";
export type ChequeStatus =
  | "PORTFOLIO"
  | "DEPOSITED"
  | "ENDORSED"
  | "CLEARED"
  | "BOUNCED"
  | "CANCELLED";

export const STATUS_LABELS: Record<Direction, Record<ChequeStatus, string>> = {
  RECEIVED: {
    PORTFOLIO: "Portföyde",
    DEPOSITED: "Bankada tahsilde",
    ENDORSED: "Ciro edildi",
    CLEARED: "Tahsil edildi",
    BOUNCED: "Karşılıksız",
    CANCELLED: "İade / iptal",
  },
  GIVEN: {
    PORTFOLIO: "Ödenecek",
    DEPOSITED: "Ödenecek",
    ENDORSED: "Ödenecek",
    CLEARED: "Ödendi",
    BOUNCED: "Karşılıksız",
    CANCELLED: "İade alındı",
  },
};

/** Bir durumdan gidilebilecek durumlar. */
export function nextStatuses(
  direction: Direction,
  status: ChequeStatus,
): ChequeStatus[] {
  if (direction === "GIVEN") {
    return (
      (
        {
          PORTFOLIO: ["CLEARED", "BOUNCED", "CANCELLED"],
          CLEARED: ["PORTFOLIO"],
          BOUNCED: ["CLEARED", "PORTFOLIO"],
          CANCELLED: ["PORTFOLIO"],
        } as Partial<Record<ChequeStatus, ChequeStatus[]>>
      )[status] ?? ["PORTFOLIO"]
    );
  }
  const map: Record<ChequeStatus, ChequeStatus[]> = {
    PORTFOLIO: ["DEPOSITED", "CLEARED", "ENDORSED", "BOUNCED", "CANCELLED"],
    DEPOSITED: ["CLEARED", "BOUNCED", "PORTFOLIO"],
    ENDORSED: ["BOUNCED", "PORTFOLIO"],
    CLEARED: ["PORTFOLIO"],
    BOUNCED: ["CLEARED", "PORTFOLIO", "CANCELLED"],
    CANCELLED: ["PORTFOLIO"],
  };
  return map[status];
}

/** Para beklenen (alınan) / ödenecek (verilen) durumlar. */
export function isOpen(direction: Direction, status: ChequeStatus): boolean {
  return direction === "RECEIVED"
    ? status === "PORTFOLIO" || status === "DEPOSITED"
    : status === "PORTFOLIO";
}

export const SOON_DAYS = 7;

export function dueState(
  dueDate: Date,
  today: Date,
): "OVERDUE" | "TODAY" | "SOON" | "LATER" {
  const days = Math.round((dueDate.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return "OVERDUE";
  if (days === 0) return "TODAY";
  return days <= SOON_DAYS ? "SOON" : "LATER";
}

export type ChequeLike = {
  direction: Direction;
  status: ChequeStatus;
  dueDate: Date;
  amountTry: Decimal | null;
};

const monthKey = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/** Açık çek / senetlerin özeti; amountTry'si olmayan (kuru bilinmeyen) kayıtlar sayılır ama toplama girmez. */
export function chequeSummary(cheques: ChequeLike[], today: Date) {
  const horizon = new Date(today.getTime() + 30 * 86_400_000);
  const zero = () => new Decimal(0);
  const s = {
    receivedOpen: zero(),
    receivedCount: 0,
    givenOpen: zero(),
    givenCount: 0,
    overdueReceived: zero(),
    overdueGiven: zero(),
    next30In: zero(),
    next30Out: zero(),
    missingRate: 0,
  };
  for (const c of cheques) {
    if (!isOpen(c.direction, c.status)) continue;
    if (!c.amountTry) {
      s.missingRate++;
      continue;
    }
    const overdue = c.dueDate < today;
    const soon = !overdue && c.dueDate <= horizon;
    if (c.direction === "RECEIVED") {
      s.receivedOpen = s.receivedOpen.plus(c.amountTry);
      s.receivedCount++;
      if (overdue) s.overdueReceived = s.overdueReceived.plus(c.amountTry);
      if (soon) s.next30In = s.next30In.plus(c.amountTry);
    } else {
      s.givenOpen = s.givenOpen.plus(c.amountTry);
      s.givenCount++;
      if (overdue) s.overdueGiven = s.overdueGiven.plus(c.amountTry);
      if (soon) s.next30Out = s.next30Out.plus(c.amountTry);
    }
  }
  return s;
}

/** Vade takvimi: bugünün ayından başlayarak aylara göre tahsil edilecek / ödenecek (vadesi geçenler ilk aya). */
export function dueCalendar(cheques: ChequeLike[], today: Date, months = 6) {
  const start = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1),
  );
  const rows = Array.from({ length: months }, (_, i) => {
    const d = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1),
    );
    return {
      month: monthKey(d),
      date: d,
      incoming: new Decimal(0),
      outgoing: new Decimal(0),
      net: new Decimal(0),
    };
  });
  const later = { incoming: new Decimal(0), outgoing: new Decimal(0) };
  for (const c of cheques) {
    if (!isOpen(c.direction, c.status) || !c.amountTry) continue;
    const key = c.dueDate < start ? rows[0].month : monthKey(c.dueDate);
    const row = rows.find((r) => r.month === key);
    const target = row ?? later;
    if (c.direction === "RECEIVED")
      target.incoming = target.incoming.plus(c.amountTry);
    else target.outgoing = target.outgoing.plus(c.amountTry);
  }
  for (const r of rows) r.net = r.incoming.minus(r.outgoing);
  return { rows, later };
}
