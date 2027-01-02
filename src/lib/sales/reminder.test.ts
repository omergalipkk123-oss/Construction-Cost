import { describe, expect, it } from "vitest";
import { reminderMessage, whatsappPhone, whatsappUrl } from "./reminder";

describe("taksit hatırlatma", () => {
  it("telefon numarasını WhatsApp biçimine çevirir", () => {
    expect(whatsappPhone("0532 123 45 67")).toBe("905321234567");
    expect(whatsappPhone("532-123-4567")).toBe("905321234567");
    expect(whatsappPhone("+90 (532) 123 45 67")).toBe("905321234567");
    expect(whatsappPhone("0090 532 123 45 67")).toBe("905321234567");
    expect(whatsappPhone("+49 151 2345 6789")).toBe("4915123456789");
    expect(whatsappPhone("0212 555 11 22")).toBeNull();
    expect(whatsappPhone("")).toBeNull();
  });

  it("geciken ve yaklaşan taksit mesajı", () => {
    const base = {
      customer: "Ali Veli",
      project: "SADETTİN",
      unit: "A Blok No 5",
      dueDate: "15.01.2027",
      amount: "₺250.000,00",
    };
    expect(reminderMessage({ ...base, daysOverdue: 12 })).toContain(
      "12 gündür gecikmededir",
    );
    const soon = reminderMessage({ ...base, daysOverdue: 0 });
    expect(soon).toContain("hatırlatmadır");
    expect(soon.startsWith("Sayın Ali Veli,")).toBe(true);
    expect(whatsappUrl("905321234567", "a b")).toBe(
      "https://wa.me/905321234567?text=a%20b",
    );
  });
});
