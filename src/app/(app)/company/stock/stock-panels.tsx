"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownToLineIcon, ArrowLeftRightIcon, ArrowUpFromLineIcon, ClipboardCheckIcon, MapPinPlusIcon, PackagePlusIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { FormError, FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useAction } from "@/components/use-action";
import { Decimal, formatMoney, formatNumber, parseDecimalInput } from "@/lib/format";
import { STOCK_UNITS } from "@/lib/stock/stock";
import { cn } from "@/lib/utils";
import {
  addStockCountAction,
  addStockMovementAction,
  addStockTransferAction,
  deleteStockItemAction,
  deleteStockMovementAction,
  saveStockItemAction,
  saveStockLocationAction,
} from "./actions";

export type ItemOption = { id: string; name: string; unit: string; byLocation: Record<string, string> };
export type LocationOption = { id: string; name: string; active: boolean };
export type ProjectOption = { id: string; name: string };

// ─── Malzeme kartı ───────────────────────────────────────────────

export type ItemForm = { code: string; name: string; category: string; unit: string; minQuantity: string; notes: string; active: boolean };
const EMPTY_ITEM: ItemForm = { code: "", name: "", category: "", unit: "adet", minQuantity: "", notes: "", active: true };

export function ItemDialog({ itemId, initial, categories = [] }: { itemId?: string; initial?: ItemForm; categories?: string[] }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<ItemForm>(initial ?? EMPTY_ITEM);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const router = useRouter();
  const set = (patch: Partial<ItemForm>) => setF((v) => ({ ...v, ...patch }));
  return (
    <>
      {itemId ? (
        <Button variant="outline" onClick={() => (reset(), setF(initial ?? EMPTY_ITEM), setOpen(true))}>
          <PencilIcon />
          Malzemeyi düzenle
        </Button>
      ) : (
        <Button variant="outline" onClick={() => (reset(), setF(EMPTY_ITEM), setOpen(true))}>
          <PackagePlusIcon />
          Malzeme ekle
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{itemId ? "Malzemeyi düzenle" : "Yeni malzeme"}</DialogTitle>
            <DialogDescription>Stokta tutacağınız malzeme. Miktarı “Giriş” ile eklersiniz; burada yalnız kartı açılır.</DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="si-name" label="Malzeme adı" required error={fieldErrors.name} className="sm:col-span-2">
              <Input id="si-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="ör. Çimento CEM I 42,5" />
            </FormField>
            <FormField id="si-unit" label="Birim" required error={fieldErrors.unit}>
              <Input id="si-unit" list="si-units" value={f.unit} onChange={(e) => set({ unit: e.target.value })} />
              <datalist id="si-units">
                {STOCK_UNITS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </FormField>
            <FormField id="si-cat" label="Grup" error={fieldErrors.category} hint="ör. Kaba yapı, Elektrik, Boya">
              <Input id="si-cat" list="si-cats" value={f.category} onChange={(e) => set({ category: e.target.value })} />
              <datalist id="si-cats">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </FormField>
            <FormField id="si-code" label="Kod" error={fieldErrors.code}>
              <Input id="si-code" value={f.code} onChange={(e) => set({ code: e.target.value })} />
            </FormField>
            <FormField id="si-min" label="Kritik stok" error={fieldErrors.minQuantity} hint="Toplam bunun altına düşünce uyarır">
              <Input id="si-min" inputMode="decimal" value={f.minQuantity} onChange={(e) => set({ minQuantity: e.target.value })} />
            </FormField>
            <FormField id="si-notes" label="Not" className="sm:col-span-2">
              <Input id="si-notes" value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
            </FormField>
            {itemId && (
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Checkbox checked={f.active} onCheckedChange={(v) => set({ active: v === true })} />
                Kullanımda (kullanılmayan malzemeler listenin sonunda soluk görünür)
              </label>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                run(
                  () => saveStockItemAction(itemId ?? null, f),
                  (r) => {
                    setOpen(false);
                    if (!itemId) router.push(`/company/stock/${r.id}`);
                  },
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

export function DeleteItemButton({ itemId }: { itemId: string }) {
  const { run, error, pending } = useAction();
  const router = useRouter();
  return (
    <span className="inline-flex flex-col gap-1">
      <Button variant="outline" className="text-destructive" disabled={pending} onClick={() => confirm("Malzeme silinsin mi?") && run(() => deleteStockItemAction(itemId), () => router.push("/company/stock"))}>
        <Trash2Icon />
        Malzemeyi sil
      </Button>
      <FormError message={error} />
    </span>
  );
}

// ─── Depo / şantiye ──────────────────────────────────────────────

export function LocationDialog({ projects, location }: { projects: ProjectOption[]; location?: { id: string; name: string; projectId: string | null; active: boolean; sortOrder: number } }) {
  const empty = { name: "", projectId: "", active: true, sortOrder: "" };
  const init = () => (location ? { name: location.name, projectId: location.projectId ?? "", active: location.active, sortOrder: String(location.sortOrder) } : empty);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(init);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<typeof empty>) => setF((v) => ({ ...v, ...patch }));
  return (
    <>
      {location ? (
        <Button size="icon-sm" variant="ghost" aria-label={`${location.name} düzenle`} onClick={() => (reset(), setF(init()), setOpen(true))}>
          <PencilIcon />
        </Button>
      ) : (
        <Button variant="outline" onClick={() => (reset(), setF(empty), setOpen(true))}>
          <MapPinPlusIcon />
          Depo / şantiye ekle
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{location ? "Yeri düzenle" : "Yeni depo / şantiye"}</DialogTitle>
            <DialogDescription>Malzemenin durduğu yer. Şantiyeyse projesini seçin; oradan yapılan çıkışlar o projeye yazılır.</DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="sl-name" label="Ad" required error={fieldErrors.name} className="sm:col-span-2">
              <Input id="sl-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="ör. SADETTİN şantiyesi" />
            </FormField>
            <FormField id="sl-project" label="Bağlı proje" error={fieldErrors.projectId}>
              <NativeSelect id="sl-project" value={f.projectId} onChange={(e) => set({ projectId: e.target.value })}>
                <option value="">— Yok (depo) —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="sl-order" label="Sıra" error={fieldErrors.sortOrder}>
              <Input id="sl-order" inputMode="numeric" value={f.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} />
            </FormField>
            {location && (
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Checkbox checked={f.active} onCheckedChange={(v) => set({ active: v === true })} />
                Kullanımda
              </label>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button disabled={pending} onClick={() => run(() => saveStockLocationAction(location?.id ?? null, f), () => setOpen(false))}>
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Hareketler ──────────────────────────────────────────────────

type Kind = "IN" | "OUT" | "TRANSFER" | "COUNT";
const KIND: Record<Kind, { label: string; title: string; icon: typeof ArrowDownToLineIcon; help: string }> = {
  IN: { label: "Giriş", title: "Stok girişi", icon: ArrowDownToLineIcon, help: "Depoya veya şantiyeye gelen malzeme (satın alma, iade). Birim fiyat girilirse stok değeri hesaplanır." },
  OUT: { label: "Çıkış", title: "Stok çıkışı", icon: ArrowUpFromLineIcon, help: "Kullanılan, verilen veya fire olan malzeme. Hangi projede kullanıldığını seçin." },
  TRANSFER: { label: "Transfer", title: "Yerler arası transfer", icon: ArrowLeftRightIcon, help: "Malzemeyi bir yerden başka bir yere (ör. depodan şantiyeye) taşıma." },
  COUNT: { label: "Sayım", title: "Sayım", icon: ClipboardCheckIcon, help: "Yerde saydığınız miktarı yazın; kayıttaki miktarla fark tek kayıt olarak düzeltilir." },
};

export function MovementDialog({
  kind,
  items,
  locations,
  projects,
  itemId,
  today,
  variant = "outline",
}: {
  kind: Kind;
  items: ItemOption[];
  locations: LocationOption[];
  projects: ProjectOption[];
  itemId?: string;
  today: string;
  variant?: "outline" | "default";
}) {
  const active = locations.filter((l) => l.active);
  const empty = () => ({
    itemId: itemId ?? items[0]?.id ?? "",
    locationId: active[0]?.id ?? "",
    toId: active[1]?.id ?? "",
    date: today,
    quantity: "",
    unitPrice: "",
    counterparty: "",
    projectId: "",
    description: "",
  });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const [done, setDone] = useState<string | null>(null);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<ReturnType<typeof empty>>) => setF((v) => ({ ...v, ...patch }));
  const meta = KIND[kind];
  const item = items.find((i) => i.id === f.itemId);
  const avail = item ? new Decimal(item.byLocation[f.locationId] ?? "0") : new Decimal(0);
  const qty = parseDecimalInput(f.quantity);
  const price = parseDecimalInput(f.unitPrice);
  const lineTotal = kind === "IN" && qty.ok && qty.value && price.ok && price.value ? qty.value.times(price.value) : null;
  if (items.length === 0 || active.length === 0 || (kind === "TRANSFER" && active.length < 2)) return null;

  const submit = () => {
    if (kind === "TRANSFER") return run(() => addStockTransferAction({ itemId: f.itemId, fromId: f.locationId, toId: f.toId, date: f.date, quantity: f.quantity, description: f.description }), () => setOpen(false));
    if (kind === "COUNT") return run(() => addStockCountAction({ itemId: f.itemId, locationId: f.locationId, date: f.date, counted: f.quantity, description: f.description }), (r) => setDone(r.diff));
    return run(() => addStockMovementAction({ ...f, type: kind }), () => setOpen(false));
  };

  return (
    <>
      <Button variant={variant} onClick={() => (reset(), setF(empty()), setDone(null), setOpen(true))}>
        <meta.icon />
        {meta.label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{meta.title}</DialogTitle>
            <DialogDescription>{meta.help}</DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          {done ? (
            <p className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              Sayım kaydedildi. Fark: {Number(done) > 0 ? "+" : ""}
              {formatNumber(done, 3)} {item?.unit}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="sm-item" label="Malzeme" required className="sm:col-span-2">
                <NativeSelect id="sm-item" value={f.itemId} onChange={(e) => set({ itemId: e.target.value })} disabled={Boolean(itemId)}>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.unit})
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField id="sm-loc" label={kind === "TRANSFER" ? "Çıkan yer" : kind === "IN" ? "Geldiği yer" : "Yer"} required>
                <NativeSelect id="sm-loc" value={f.locationId} onChange={(e) => set({ locationId: e.target.value })}>
                  {active.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              {kind === "TRANSFER" ? (
                <FormField id="sm-to" label="Giden yer" required>
                  <NativeSelect id="sm-to" value={f.toId} onChange={(e) => set({ toId: e.target.value })}>
                    {active.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </NativeSelect>
                </FormField>
              ) : (
                <FormField id="sm-date" label="Tarih" required error={fieldErrors.date}>
                  <Input id="sm-date" type="date" value={f.date} max={today} onChange={(e) => set({ date: e.target.value })} />
                </FormField>
              )}
              {kind === "TRANSFER" && (
                <FormField id="sm-date" label="Tarih" required error={fieldErrors.date}>
                  <Input id="sm-date" type="date" value={f.date} max={today} onChange={(e) => set({ date: e.target.value })} />
                </FormField>
              )}
              <FormField
                id="sm-qty"
                label={kind === "COUNT" ? `Sayılan miktar (${item?.unit ?? ""})` : `Miktar (${item?.unit ?? ""})`}
                required
                error={fieldErrors.quantity ?? fieldErrors.counted}
                hint={kind === "IN" ? undefined : `Bu yerde kayıtta: ${formatNumber(avail, 3)} ${item?.unit ?? ""}`}
              >
                <Input id="sm-qty" inputMode="decimal" value={f.quantity} onChange={(e) => set({ quantity: e.target.value })} />
              </FormField>
              {kind === "IN" && (
                <>
                  <FormField id="sm-price" label="Birim fiyat (TL, KDV hariç)" error={fieldErrors.unitPrice} hint={lineTotal ? `Tutar ${formatMoney(lineTotal)}` : "İsteğe bağlı"}>
                    <Input id="sm-price" inputMode="decimal" value={f.unitPrice} onChange={(e) => set({ unitPrice: e.target.value })} />
                  </FormField>
                  <FormField id="sm-party" label="Tedarikçi">
                    <Input id="sm-party" value={f.counterparty} onChange={(e) => set({ counterparty: e.target.value })} />
                  </FormField>
                </>
              )}
              {kind === "OUT" && (
                <>
                  <FormField id="sm-project" label="Kullanıldığı proje" hint="Boşsa yerin projesi">
                    <NativeSelect id="sm-project" value={f.projectId} onChange={(e) => set({ projectId: e.target.value })}>
                      <option value="">—</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </FormField>
                  <FormField id="sm-party" label="Teslim alan">
                    <Input id="sm-party" value={f.counterparty} onChange={(e) => set({ counterparty: e.target.value })} placeholder="ör. sıva taşeronu" />
                  </FormField>
                </>
              )}
              <FormField id="sm-desc" label="Açıklama" className="sm:col-span-2">
                <Input id="sm-desc" value={f.description} onChange={(e) => set({ description: e.target.value })} placeholder={kind === "IN" ? "ör. irsaliye no 1234" : kind === "OUT" ? "ör. 3. kat sıvası" : ""} />
              </FormField>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {done ? "Kapat" : "Vazgeç"}
            </Button>
            {!done && (
              <Button disabled={pending} onClick={submit}>
                Kaydet
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteMovementButton({ movementId, transfer }: { movementId: string; transfer: boolean }) {
  const { run, error, pending } = useAction();
  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        className="text-destructive"
        aria-label="Hareketi sil"
        disabled={pending}
        onClick={() => confirm(transfer ? "Transfer iki yerden birlikte silinsin mi?" : "Hareket silinsin mi?") && run(() => deleteStockMovementAction(movementId))}
      >
        <Trash2Icon />
      </Button>
      <FormError message={error} />
    </>
  );
}

// ─── Stok listesi (arama ve süzme) ───────────────────────────────

export type StockRow = {
  id: string;
  code: string | null;
  name: string;
  category: string | null;
  unit: string;
  active: boolean;
  total: string;
  minQuantity: string | null;
  averageCost: string | null;
  value: string | null;
  status: "OUT" | "LOW" | "OK";
  byLocation: Record<string, string>;
};

const STATUS_LABEL = { OUT: "Bitti", LOW: "Azaldı", OK: "" } as const;

export function StockTable({ rows, locations }: { rows: StockRow[]; locations: LocationOption[] }) {
  const [q, setQ] = useState("");
  const [loc, setLoc] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const shown = useMemo(() => {
    const s = q.trim().toLocaleLowerCase("tr");
    return rows.filter(
      (r) =>
        (!s || [r.name, r.code, r.category].some((x) => x?.toLocaleLowerCase("tr").includes(s))) &&
        (!loc || (r.byLocation[loc] && Number(r.byLocation[loc]) !== 0)) &&
        (!onlyLow || r.status !== "OK"),
    );
  }, [rows, q, loc, onlyLow]);
  const visibleLocations = locations.filter((l) => l.active || rows.some((r) => r.byLocation[l.id]));
  const showColumns = visibleLocations.length <= 4;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Malzeme ara" placeholder="Malzeme ara…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <NativeSelect aria-label="Yer" value={loc} onChange={(e) => setLoc(e.target.value)} className="max-w-[220px]">
          <option value="">Tüm yerler</option>
          {visibleLocations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </NativeSelect>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={onlyLow} onCheckedChange={(v) => setOnlyLow(v === true)} />
          Yalnız kritik stok
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Malzeme</th>
              {showColumns && visibleLocations.map((l) => (
                <th key={l.id} className="px-2 py-2 text-right font-medium">
                  {l.name}
                </th>
              ))}
              <th className="px-2 py-2 text-right font-medium">{loc ? "Bu yerde" : "Toplam"}</th>
              <th className="px-2 py-2 text-right font-medium">Ort. birim maliyet</th>
              <th className="px-4 py-2 text-right font-medium">Stok değeri</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={99} className="px-4 py-6 text-center text-muted-foreground">
                  Eşleşen malzeme yok.
                </td>
              </tr>
            )}
            {shown.map((r) => {
              const qty = loc ? (r.byLocation[loc] ?? "0") : r.total;
              return (
                <tr key={r.id} className={cn("border-b last:border-0", !r.active && "opacity-50")}>
                  <td className="px-4 py-2">
                    <Link href={`/company/stock/${r.id}`} className="font-medium hover:underline">
                      {r.name}
                    </Link>
                    {r.status !== "OK" && (
                      <Badge variant="outline" className={cn("ml-2", r.status === "OUT" ? "border-red-300 bg-red-50 text-red-700" : "border-amber-300 bg-amber-50 text-amber-800")}>
                        {STATUS_LABEL[r.status]}
                      </Badge>
                    )}
                    <span className="block text-xs text-muted-foreground">
                      {[r.code, r.category, r.minQuantity ? `kritik ${formatNumber(r.minQuantity, 3)} ${r.unit}` : null].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  {showColumns &&
                    visibleLocations.map((l) => (
                      <td key={l.id} className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                        {r.byLocation[l.id] ? formatNumber(r.byLocation[l.id], 3) : "—"}
                      </td>
                    ))}
                  <td className={cn("px-2 py-2 text-right font-medium tabular-nums", Number(qty) < 0 && "text-destructive")}>
                    {formatNumber(qty, 3)} <span className="text-xs font-normal text-muted-foreground">{r.unit}</span>
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">{r.averageCost ? formatMoney(r.averageCost) : "—"}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.averageCost ? formatMoney(new Decimal(qty).times(r.averageCost)) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
