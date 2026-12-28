import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Figure, NoAccess } from "@/components/purchasing/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { dateToDateInput, decimalToInput, formatDateOnly, formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ActionError } from "@/server/access";
import { getStockItem } from "@/server/stock";
import { DeleteItemButton, DeleteMovementButton, ItemDialog, MovementDialog } from "../stock-panels";

export const metadata: Metadata = { title: "Malzeme stoğu" };

const TYPE_LABELS = { IN: "Giriş", OUT: "Çıkış", TRANSFER: "Transfer", COUNT: "Sayım" } as const;
const TYPE_STYLES = {
  IN: "border-emerald-300 bg-emerald-50 text-emerald-800",
  OUT: "",
  TRANSFER: "border-sky-300 bg-sky-50 text-sky-800",
  COUNT: "border-amber-300 bg-amber-50 text-amber-800",
} as const;

export default async function StockItemPage({ params }: PageProps<"/company/stock/[itemId]">) {
  const { itemId } = await params;
  let data: Awaited<ReturnType<typeof getStockItem>>;
  try {
    data = await getStockItem(itemId);
  } catch (error) {
    if (error instanceof ActionError) return <NoAccess text={error.message} />;
    throw error;
  }
  if (!data) notFound();
  const { item } = data;
  const today = dateToDateInput(new Date());
  const unit = item.unit;
  const qty = (v: { toString(): string }) => `${formatNumber(v, 3)} ${unit}`;
  const option = { id: item.id, name: item.name, unit, byLocation: Object.fromEntries(data.byLocation.map((l) => [l.id, l.quantity.toString()])) };
  const dialogs = { items: [option], locations: data.locations.map((l) => ({ id: l.id, name: l.name, active: l.active })), projects: data.projects, itemId: item.id, today };

  return (
    <>
      <PageHeader
        title={item.name}
        description={[item.code, item.category, `Birim: ${unit}`].filter(Boolean).join(" · ")}
        actions={
          <Button asChild variant="ghost">
            <Link href="/company/stock">
              <ArrowLeftIcon />
              Tüm stok
            </Link>
          </Button>
        }
      >
        {!item.active && (
          <Badge variant="secondary" className="mt-2">
            Kullanımda değil
          </Badge>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4">
        <Card className="py-4">
          <CardContent className="grid gap-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Toplam stok</p>
                <p className={cn("text-3xl font-semibold tabular-nums", data.status !== "OK" && "text-amber-700", data.total.isNegative() && "text-destructive")}>{qty(data.total)}</p>
                {data.status !== "OK" && <p className="text-xs text-amber-800">{data.status === "OUT" ? "Stok bitti" : "Kritik stok altında"}</p>}
              </div>
              <Figure label="Kritik stok" value={item.minQuantity ? qty(item.minQuantity) : "—"} />
              <Figure label="Ort. birim maliyet" value={data.averageCost ? formatMoney(data.averageCost) : "—"} note="Fiyatlı girişlerin ağırlıklı ortalaması" />
              <Figure label="Stok değeri" value={data.value ? formatMoney(data.value) : "—"} />
            </div>
            {item.notes && <p className="text-sm text-muted-foreground">{item.notes}</p>}
            {data.canManage && (
              <div className="flex flex-wrap gap-2">
                {item.active && (
                  <>
                    <MovementDialog kind="IN" variant="default" {...dialogs} />
                    <MovementDialog kind="OUT" {...dialogs} />
                    <MovementDialog kind="TRANSFER" {...dialogs} />
                    <MovementDialog kind="COUNT" {...dialogs} />
                  </>
                )}
                <ItemDialog
                  itemId={item.id}
                  initial={{ code: item.code ?? "", name: item.name, category: item.category ?? "", unit, minQuantity: item.minQuantity ? decimalToInput(item.minQuantity) : "", notes: item.notes ?? "", active: item.active }}
                />
                {data.movements.length === 0 && <DeleteItemButton itemId={item.id} />}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Nerede ne kadar var?</CardTitle>
            </CardHeader>
            {data.byLocation.length === 0 ? (
              <CardContent className="pb-6 text-sm text-muted-foreground">Stokta yok.</CardContent>
            ) : (
              <ul className="divide-y border-t text-sm">
                {data.byLocation.map((l) => (
                  <li key={l.id} className="flex justify-between gap-2 px-4 py-2">
                    <span>{l.name}</span>
                    <span className={cn("font-medium tabular-nums", l.quantity.isNegative() && "text-destructive")}>{qty(l.quantity)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Projelerde kullanılan</CardTitle>
              <CardDescription>Çıkışların projelere göre toplamı.</CardDescription>
            </CardHeader>
            {data.usage.length === 0 ? (
              <CardContent className="pb-6 text-sm text-muted-foreground">Henüz projeye çıkış yok.</CardContent>
            ) : (
              <ul className="divide-y border-t text-sm">
                {data.usage.map((u) => (
                  <li key={u.name} className="flex justify-between gap-2 px-4 py-2">
                    <span>{u.name}</span>
                    <span className="font-medium tabular-nums">
                      {qty(u.qty)}
                      {data.averageCost && <span className="ml-2 text-xs font-normal text-muted-foreground">≈ {formatMoney(u.qty.times(data.averageCost))}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4">
            <CardTitle>Hareketler</CardTitle>
            <CardDescription>En yeni üstte; sağdaki küçük rakam hareketten sonra o yerde kalan miktardır.</CardDescription>
          </CardHeader>
          {data.movements.length === 0 ? (
            <CardContent className="pb-6 text-sm text-muted-foreground">Henüz hareket yok. “Giriş” ile başlayın.</CardContent>
          ) : (
            <ul className="divide-y border-t text-sm">
              {data.movements.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{formatDateOnly(m.date)}</span>
                      <Badge variant="outline" className={TYPE_STYLES[m.type]}>
                        {TYPE_LABELS[m.type]}
                      </Badge>
                      <span>{m.location.name}</span>
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {[m.project?.name, m.counterparty, m.description, m.unitPrice ? `${formatMoney(m.unitPrice)} / ${unit}` : null, m.createdBy.name].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="ml-auto text-right">
                    <span className={cn("block font-medium tabular-nums", m.quantity.isPositive() ? "text-emerald-700" : "")}>
                      {m.quantity.isPositive() ? "+" : "−"}
                      {qty(m.quantity.abs())}
                    </span>
                    <span className="block text-[11px] tabular-nums text-muted-foreground">{qty(m.balance)}</span>
                  </span>
                  {data.canManage && <DeleteMovementButton movementId={m.id} transfer={Boolean(m.transferGroupId)} />}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
