"use client";

import { useState } from "react";
import {
  CoinsIcon,
  MinusCircleIcon,
  PencilIcon,
  PlusCircleIcon,
  PlusIcon,
  RefreshCwIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react";
import { FormError, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useAction } from "@/components/use-action";
import { MARKET_CODES } from "@/lib/cash-assets/market";
import { formatMoney, formatNumber, parseDecimalInput } from "@/lib/format";
import {
  addCashAssetTradeAction,
  addSuggestedCashAssetsAction,
  deleteCashAssetAction,
  deleteCashAssetTradeAction,
  refreshCurrencyRatesAction,
  saveCashAssetAction,
  setCashAssetPriceAction,
} from "./actions";

export type AssetOption = {
  id: string;
  name: string;
  unit: string;
  quantity: string;
  currentPrice: string | null;
  isCurrency: boolean;
};

export function SuggestedAssetsButton() {
  const { run, error, pending } = useAction();
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        disabled={pending}
        onClick={() => run(() => addSuggestedCashAssetsAction())}
      >
        <CoinsIcon />
        Dolar, euro ve altın türlerini ekle
      </Button>
      <FormError message={error} />
    </span>
  );
}

export function RefreshRatesButton() {
  const { run, error, pending } = useAction();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => (
          setMsg(null),
          run(
            () => refreshCurrencyRatesAction(),
            (r) => setMsg(r.message),
          )
        )}
      >
        <RefreshCwIcon className={pending ? "animate-spin" : undefined} />
        Fiyatları güncelle
      </Button>
      <FormError message={error} />
      {msg && <span className="text-xs text-emerald-700">{msg}</span>}
    </span>
  );
}

type AssetForm = {
  name: string;
  kind: "CURRENCY" | "GOLD" | "OTHER";
  unit: string;
  currency: string;
  marketCode: string;
  active: boolean;
  sortOrder: string;
};
const EMPTY: AssetForm = {
  name: "",
  kind: "GOLD",
  unit: "gram",
  currency: "",
  marketCode: "",
  active: true,
  sortOrder: "",
};

export function AssetDialog({
  asset,
  tradeCount = 0,
}: {
  asset?: { id: string } & AssetForm;
  tradeCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<AssetForm>(asset ?? EMPTY);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<AssetForm>) => setF((v) => ({ ...v, ...patch }));
  return (
    <>
      {asset ? (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`${asset.name} düzenle`}
          onClick={() => (reset(), setF(asset), setOpen(true))}
        >
          <PencilIcon />
        </Button>
      ) : (
        <Button
          variant="outline"
          onClick={() => (reset(), setF(EMPTY), setOpen(true))}
        >
          <PlusIcon />
          Varlık türü ekle
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {asset ? "Varlığı düzenle" : "Yeni varlık türü"}
            </DialogTitle>
            <DialogDescription>
              Kasada tuttuğunuz döviz veya altın türü (ör. Reşat altını, 14 ayar
              altın).
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              id="ca-name"
              label="Ad"
              required
              error={fieldErrors.name}
              className="sm:col-span-2"
            >
              <Input
                id="ca-name"
                value={f.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            </FormField>
            <FormField id="ca-kind" label="Tür" required>
              <NativeSelect
                id="ca-kind"
                value={f.kind}
                onChange={(e) => {
                  const kind = e.target.value as AssetForm["kind"];
                  set(
                    kind === "CURRENCY"
                      ? {
                          kind,
                          currency: f.currency || "USD",
                          unit: f.currency || "USD",
                        }
                      : { kind, currency: "" },
                  );
                }}
              >
                <option value="GOLD">Altın</option>
                <option value="CURRENCY">Döviz</option>
                <option value="OTHER">Diğer</option>
              </NativeSelect>
            </FormField>
            {f.kind === "CURRENCY" ? (
              <FormField
                id="ca-cur"
                label="Para birimi"
                required
                error={fieldErrors.currency}
                hint="Güncel değer TCMB kuruyla hesaplanır"
              >
                <NativeSelect
                  id="ca-cur"
                  value={f.currency}
                  onChange={(e) =>
                    set({ currency: e.target.value, unit: e.target.value })
                  }
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </NativeSelect>
              </FormField>
            ) : (
              <FormField
                id="ca-unit"
                label="Birim"
                required
                error={fieldErrors.unit}
                hint="gram, adet …"
              >
                <Input
                  id="ca-unit"
                  list="ca-units"
                  value={f.unit}
                  onChange={(e) => set({ unit: e.target.value })}
                />
                <datalist id="ca-units">
                  <option value="gram" />
                  <option value="adet" />
                </datalist>
              </FormField>
            )}
            <FormField
              id="ca-market"
              label="Otomatik fiyat"
              hint="Fiyat internetten her 2 saatte bir alınır"
            >
              <NativeSelect
                id="ca-market"
                value={f.marketCode}
                onChange={(e) => set({ marketCode: e.target.value })}
              >
                <option value="">— Yok (elle girilir) —</option>
                {MARKET_CODES.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.label}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="ca-order" label="Sıra" error={fieldErrors.sortOrder}>
              <Input
                id="ca-order"
                inputMode="numeric"
                value={f.sortOrder}
                onChange={(e) => set({ sortOrder: e.target.value })}
              />
            </FormField>
            {asset && (
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Checkbox
                  checked={f.active}
                  onCheckedChange={(v) => set({ active: v === true })}
                />
                Kullanımda
              </label>
            )}
          </div>
          <DialogFooter>
            {asset && (
              <DeleteAssetButton
                assetId={asset.id}
                name={asset.name}
                tradeCount={tradeCount}
                onDone={() => setOpen(false)}
              />
            )}
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                run(
                  () => saveCashAssetAction(asset?.id ?? null, f),
                  () => setOpen(false),
                )
              }
            >
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function deleteQuestion(name: string, tradeCount: number) {
  return tradeCount
    ? `“${name}” ve ${tradeCount} alış / satış kaydı silinsin mi? Bu geri alınamaz.`
    : `“${name}” silinsin mi?`;
}

function DeleteAssetButton({
  assetId,
  name,
  tradeCount,
  onDone,
}: {
  assetId: string;
  name: string;
  tradeCount: number;
  onDone: () => void;
}) {
  const { run, error, pending } = useAction();
  return (
    <span className="mr-auto inline-flex flex-col gap-1">
      <Button
        variant="ghost"
        className="text-destructive"
        disabled={pending}
        onClick={() =>
          confirm(deleteQuestion(name, tradeCount)) &&
          run(() => deleteCashAssetAction(assetId), onDone)
        }
      >
        <Trash2Icon />
        Sil
      </Button>
      <FormError message={error} />
    </span>
  );
}

/** Satırdaki çöp kutusu: varlık türünü (varsa kayıtlarıyla) siler. */
export function DeleteAssetIconButton({
  assetId,
  name,
  tradeCount,
}: {
  assetId: string;
  name: string;
  tradeCount: number;
}) {
  const { run, error, pending } = useAction();
  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        className="text-destructive"
        aria-label={`${name} sil`}
        disabled={pending}
        onClick={() =>
          confirm(deleteQuestion(name, tradeCount)) &&
          run(() => deleteCashAssetAction(assetId))
        }
      >
        <Trash2Icon />
      </Button>
      <FormError message={error} />
    </>
  );
}

export function PriceDialog({
  asset,
}: {
  asset: {
    id: string;
    name: string;
    unit: string;
    currentPrice: string | null;
    isCurrency: boolean;
  };
}) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const { run, error, fieldErrors, pending, reset } = useAction();
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => (
          reset(),
          setPrice(
            asset.currentPrice ? formatNumber(asset.currentPrice, 2) : "",
          ),
          setOpen(true)
        )}
      >
        <TagIcon />
        Fiyat gir
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{asset.name}: güncel fiyat</DialogTitle>
            <DialogDescription>
              Bugün 1 {asset.unit} kaç TL ediyor? Kuyumcunun veya bankanın{" "}
              <b>alış</b> fiyatını yazın (sattığınızda eline geçecek tutar).
              {asset.isCurrency &&
                " Döviz için TCMB kuru daha yeniyse o kullanılır."}
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <FormField
            id="ca-price"
            label={`1 ${asset.unit} (TL)`}
            required
            error={fieldErrors.price}
          >
            <Input
              id="ca-price"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                run(
                  () => setCashAssetPriceAction(asset.id, { price }),
                  () => setOpen(false),
                )
              }
            >
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function TradeDialog({
  type,
  assets,
  assetId,
  today,
}: {
  type: "BUY" | "SELL";
  assets: AssetOption[];
  assetId?: string;
  today: string;
}) {
  const empty = () => ({
    assetId: assetId ?? assets[0]?.id ?? "",
    date: today,
    quantity: "",
    unitPrice: "",
    place: "",
    description: "",
  });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<ReturnType<typeof empty>>) =>
    setF((v) => ({ ...v, ...patch }));
  const asset = assets.find((a) => a.id === f.assetId);
  const q = parseDecimalInput(f.quantity);
  const p = parseDecimalInput(f.unitPrice);
  const total =
    q.ok && q.value && p.ok && p.value ? q.value.times(p.value) : null;
  const buy = type === "BUY";
  if (assets.length === 0) return null;
  return (
    <>
      {assetId ? (
        <Button
          size="sm"
          variant={buy ? "outline" : "ghost"}
          onClick={() => (reset(), setF(empty()), setOpen(true))}
        >
          {buy ? <PlusCircleIcon /> : <MinusCircleIcon />}
          {buy ? "Alış" : "Satış"}
        </Button>
      ) : (
        <Button
          variant={buy ? "default" : "outline"}
          onClick={() => (reset(), setF(empty()), setOpen(true))}
        >
          {buy ? <PlusCircleIcon /> : <MinusCircleIcon />}
          {buy ? "Alış ekle" : "Satış / bozdurma"}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {buy ? "Döviz / altın alışı" : "Döviz / altın satışı"}
            </DialogTitle>
            <DialogDescription>
              {buy
                ? "Kasaya giren döviz veya altın ve aldığınız fiyat. Daha önce alınmış olanları alış tarihi ve o günkü fiyatıyla girin; kâr / zarar bu fiyattan hesaplanır."
                : "Bozdurduğunuz veya sattığınız miktar ve aldığınız TL fiyatı. Satış en eski alıştan düşülür; kâr / zarar o alışın fiyatına göre hesaplanır."}
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              id="ct-asset"
              label="Ne?"
              required
              className="sm:col-span-2"
            >
              <NativeSelect
                id="ct-asset"
                value={f.assetId}
                onChange={(e) => set({ assetId: e.target.value })}
                disabled={Boolean(assetId)}
              >
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.unit})
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              id="ct-date"
              label="Tarih"
              required
              error={fieldErrors.date}
            >
              <Input
                id="ct-date"
                type="date"
                value={f.date}
                max={today}
                onChange={(e) => set({ date: e.target.value })}
              />
            </FormField>
            <FormField
              id="ct-qty"
              label={`Miktar (${asset?.unit ?? ""})`}
              required
              error={fieldErrors.quantity}
              hint={
                buy
                  ? undefined
                  : `Kasada: ${formatNumber(asset?.quantity ?? "0", 4)} ${asset?.unit ?? ""}`
              }
            >
              <Input
                id="ct-qty"
                inputMode="decimal"
                value={f.quantity}
                onChange={(e) => set({ quantity: e.target.value })}
              />
            </FormField>
            <FormField
              id="ct-price"
              label={`${buy ? "Alış" : "Satış"} fiyatı (1 ${asset?.unit ?? ""} kaç TL)`}
              required
              error={fieldErrors.unitPrice}
              hint={
                total
                  ? `Toplam ${formatMoney(total)}`
                  : asset?.currentPrice
                    ? `Güncel: ${formatMoney(asset.currentPrice)}`
                    : undefined
              }
              className="sm:col-span-2"
            >
              <Input
                id="ct-price"
                inputMode="decimal"
                value={f.unitPrice}
                onChange={(e) => set({ unitPrice: e.target.value })}
              />
            </FormField>
            <FormField
              id="ct-place"
              label="Nerede duruyor?"
              hint="ör. ofis kasası, banka kiralık kasa"
            >
              <Input
                id="ct-place"
                value={f.place}
                onChange={(e) => set({ place: e.target.value })}
              />
            </FormField>
            <FormField id="ct-desc" label="Açıklama">
              <Input
                id="ct-desc"
                value={f.description}
                onChange={(e) => set({ description: e.target.value })}
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                run(
                  () => addCashAssetTradeAction({ ...f, type }),
                  () => setOpen(false),
                )
              }
            >
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteTradeButton({ tradeId }: { tradeId: string }) {
  const { run, error, pending } = useAction();
  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        className="text-destructive"
        aria-label="Hareketi sil"
        disabled={pending}
        onClick={() =>
          confirm("Hareket silinsin mi?") &&
          run(() => deleteCashAssetTradeAction(tradeId))
        }
      >
        <Trash2Icon />
      </Button>
      <FormError message={error} />
    </>
  );
}
