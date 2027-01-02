import { describe, expect, it } from "vitest";
import { marketSlug, parseMarketNumber, parseMarketPrices } from "./market";

describe("piyasa fiyatları", () => {
  it("sayı biçimleri", () => {
    expect(parseMarketNumber("2.950,12")?.toString()).toBe("2950.12");
    expect(parseMarketNumber("34,1234")?.toString()).toBe("34.1234");
    expect(parseMarketNumber("12.950")?.toString()).toBe("12950");
    expect(parseMarketNumber("42.15")?.toString()).toBe("42.15");
    expect(parseMarketNumber(5820.5)?.toString()).toBe("5820.5");
    expect(parseMarketNumber("-")).toBeNull();
  });

  it("ad kısaltması", () => {
    expect(marketSlug("Gram Altın")).toBe("gram-altin");
    expect(marketSlug("Cumhuriyet Altını")).toBe("cumhuriyet-altini");
    expect(marketSlug("22 Ayar Bilezik")).toBe("22-ayar-bilezik");
  });

  it("eski ve yeni yanıt biçimi", () => {
    const v3 = parseMarketPrices({
      Update_Date: "2027-01-02 10:00",
      USD: { Alış: "42,1500", Satış: "42,2000", Tür: "Döviz" },
      "gram-altin": { Alış: "5.820,10", Satış: "5.830,00", Tür: "Altın" },
    });
    expect(v3.get("USD")?.buying.toString()).toBe("42.15");
    expect(v3.get("gram-altin")?.buying.toString()).toBe("5820.1");
    const v4 = parseMarketPrices({
      Update_Date: "x",
      Rates: {
        GRA: {
          Type: "Gold",
          Name: "Gram Altın",
          Buying: 5820.1,
          Selling: 5830,
        },
        USD: {
          Type: "Currency",
          Name: "ABD Doları",
          Buying: 42.15,
          Selling: 42.2,
        },
      },
    });
    expect(v4.get("gram-altin")?.buying.toString()).toBe("5820.1");
    expect(v4.get("USD")?.selling?.toString()).toBe("42.2");
    // Gerçek v4 yanıtı: kayıtlar en üstte, adlar tiresiz büyük harf
    const live = parseMarketPrices({
      Update_Date: "x",
      USD: { Buying: 51.8328, Type: "Currency", Selling: 51.8418 },
      GRA: {
        Selling: 5963.99,
        Type: "Gold",
        Name: "GRAMALTIN",
        Buying: 5960.42,
      },
      CEYREKALTIN: {
        Selling: 9907,
        Type: "Gold",
        Name: "CEYREKALTIN",
        Buying: 9758,
      },
      CUMHURIYETALTINI: {
        Type: "Gold",
        Name: "CUMHURIYETALTINI",
        Buying: 40084,
        Selling: 40505,
      },
      YIA: {
        Type: "Gold",
        Name: "22AYARBILEZIK",
        Buying: 5462.65,
        Selling: 5672.68,
      },
    });
    expect(live.get("USD")?.buying.toString()).toBe("51.8328");
    expect(live.get("gram-altin")?.buying.toString()).toBe("5960.42");
    expect(live.get("ceyrek-altin")?.buying.toString()).toBe("9758");
    expect(live.get("cumhuriyet-altini")?.buying.toString()).toBe("40084");
    expect(live.get("22-ayar-bilezik")?.buying.toString()).toBe("5462.65");
  });
});
