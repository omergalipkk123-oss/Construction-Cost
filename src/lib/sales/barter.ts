// Takas (barter) satışları (saf modül): bedelin bir kısmı nakit yerine alıcının yapacağı işle kapatılır.
// Takas kısmı ödeme planına girmez (beklenen tahsilat sayılmaz); alıcı iş yaptıkça "takas mahsubu"
// girilir: iş maliyete yazılır, takas bakiyesi düşer, kasadan para çıkmaz.
import Decimal from "decimal.js";

const zero = () => new Decimal(0);

/** Takas tutarı 0 ile satış toplamı (KDV dahil) arasında olmalı; nakit kısım = toplam − takas. */
export function splitBarter(totalAmount: Decimal, barterAmount: Decimal): { cash: Decimal; barter: Decimal; error: string | null } {
  if (barterAmount.isNegative()) return { cash: totalAmount, barter: zero(), error: "Takas tutarı negatif olamaz." };
  if (barterAmount.gt(totalAmount)) return { cash: zero(), barter: barterAmount, error: "Takas tutarı satış tutarını (KDV dahil) aşamaz." };
  return { cash: totalAmount.minus(barterAmount), barter: barterAmount, error: null };
}

export type BarterState = {
  /** Sözleşmede anlaşılan takas tutarı */
  agreed: Decimal;
  /** Yapılan işle kapatılan (mahsup edilen) toplam */
  settled: Decimal;
  /** Alıcının henüz işle kapatmadığı takas bakiyesi */
  remaining: Decimal;
  /** Anlaşılandan fazla mahsup edilen kısım */
  over: Decimal;
};

/** Takas bakiyesi: anlaşılan − mahsup edilen. */
export function barterState(agreed: Decimal, settlements: readonly { amount: Decimal }[]): BarterState {
  const settled = settlements.reduce((s, x) => s.plus(x.amount), zero());
  return {
    agreed,
    settled,
    remaining: Decimal.max(agreed.minus(settled), 0),
    over: Decimal.max(settled.minus(agreed), 0),
  };
}
