// Piyasa fiyatları (altın ve döviz): ücretsiz fiyat kaynağının JSON yanıtını okur (saf modül).
import Decimal from "decimal.js";

/** Otomatik fiyatı alınabilen kodlar ve adları. */
export const MARKET_CODES = [
  { code: "USD", label: "Amerikan doları" },
  { code: "EUR", label: "Euro" },
  { code: "GBP", label: "Sterlin" },
  { code: "gram-altin", label: "Gram altın" },
  { code: "ceyrek-altin", label: "Çeyrek altın" },
  { code: "yarim-altin", label: "Yarım altın" },
  { code: "tam-altin", label: "Tam altın" },
  { code: "cumhuriyet-altini", label: "Cumhuriyet altını" },
  { code: "ata-altin", label: "Ata altın" },
  { code: "resat-altin", label: "Reşat altın" },
  { code: "22-ayar-bilezik", label: "22 ayar bilezik" },
  { code: "18-ayar-altin", label: "18 ayar altın" },
  { code: "14-ayar-altin", label: "14 ayar altın" },
  { code: "gumus", label: "Gümüş (gram)" },
] as const;

export type MarketPrice = { buying: Decimal; selling: Decimal | null };

const TR: Record<string, string> = {
  ı: "i",
  İ: "i",
  ç: "c",
  Ç: "c",
  ş: "s",
  Ş: "s",
  ğ: "g",
  Ğ: "g",
  ü: "u",
  Ü: "u",
  ö: "o",
  Ö: "o",
};

/** "Gram Altın" → "gram-altin" */
export function marketSlug(name: string): string {
  return name
    .replace(/[ıİçÇşŞğĞüÜöÖ]/g, (c) => TR[c])
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** "2.950,12" / "34,1234" / "2950.12" / 2950.12 → Decimal */
export function parseMarketNumber(value: unknown): Decimal | null {
  if (typeof value === "number")
    return Number.isFinite(value) && value > 0 ? new Decimal(value) : null;
  if (typeof value !== "string") return null;
  let s = value.replace(/[^\d.,-]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  try {
    const d = new Decimal(s);
    return d.gt(0) ? d : null;
  } catch {
    return null;
  }
}

const pick = (o: Record<string, unknown>, keys: string[]) => {
  for (const k of keys) if (k in o) return o[k];
  return undefined;
};

/**
 * Yanıttaki her kaydı kodla eşler: anahtarın kendisi (USD, gram-altin) ve varsa adının kısaltması
 * ("Gram Altın" → gram-altin). Alış fiyatı zorunludur.
 */
export function parseMarketPrices(json: unknown): Map<string, MarketPrice> {
  const out = new Map<string, MarketPrice>();
  if (!json || typeof json !== "object") return out;
  const root = json as Record<string, unknown>;
  const data =
    root.Rates && typeof root.Rates === "object"
      ? (root.Rates as Record<string, unknown>)
      : root;
  for (const [key, raw] of Object.entries(data)) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const buying = parseMarketNumber(
      pick(o, ["Alış", "Alis", "alis", "Buying", "buying"]),
    );
    if (!buying) continue;
    const price = {
      buying,
      selling: parseMarketNumber(
        pick(o, ["Satış", "Satis", "satis", "Selling", "selling"]),
      ),
    };
    const name = pick(o, ["Name", "name", "İsim", "Isim"]);
    for (const code of [
      key,
      marketSlug(key),
      typeof name === "string" ? marketSlug(name) : null,
    ]) {
      if (code && !out.has(code)) out.set(code, price);
      // Yeni biçimde adlar tiresiz gelir ("GRAMALTIN"): tiresiz kısaltmayla da eşlenir.
      const compact = code ? marketSlug(code).replace(/-/g, "") : null;
      if (compact && !out.has(`~${compact}`)) out.set(`~${compact}`, price);
    }
  }
  for (const { code } of MARKET_CODES) {
    const alias = out.get(`~${code.replace(/-/g, "")}`);
    if (!out.has(code) && alias) out.set(code, alias);
  }
  return out;
}
