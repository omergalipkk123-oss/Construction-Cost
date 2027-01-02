// Taksit hatırlatma: WhatsApp'ta açılacak hazır mesaj (saf modül).

/** Türkiye telefon numarasını WhatsApp biçimine (90XXXXXXXXXX) çevirir; olmuyorsa null. */
export function whatsappPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  if (digits.length === 11 && digits.startsWith("05")) return `9${digits}`;
  if (digits.length === 12 && digits.startsWith("905")) return digits;
  // Yurt dışı numara (ülke koduyla yazılmış)
  if (
    phone.trim().startsWith("+") &&
    digits.length >= 10 &&
    digits.length <= 15
  )
    return digits;
  return null;
}

export type ReminderInput = {
  customer: string;
  project: string;
  unit: string;
  dueDate: string;
  amount: string;
  /** Gecikme günü; 0 veya eksiyse yaklaşan taksit */
  daysOverdue: number;
};

export function reminderMessage(r: ReminderInput): string {
  const head = `Sayın ${r.customer},`;
  const what = `${r.project} projesindeki ${r.unit} bağımsız bölümünüzün ${r.dueDate} vadeli ${r.amount} tutarındaki ödemesi`;
  const body =
    r.daysOverdue > 0
      ? `${what} ${r.daysOverdue} gündür gecikmededir. Ödemenizi en kısa sürede yapmanızı rica ederiz.`
      : `${what} için hatırlatmadır. Ödemenizi vadesinde yapmanızı rica ederiz.`;
  return `${head}\n${body}\nÖdemeyi yaptıysanız bu mesajı dikkate almayınız.\nSaygılarımızla.`;
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
