import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Figure, NoAccess } from "@/components/purchasing/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { dateToDateInput, formatDateOnly, formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ActionError } from "@/server/access";
import { listStock } from "@/server/stock";
import { ItemDialog, LocationDialog, MovementDialog, StockTable, type ItemOption } from "./stock-panels";

export const metadata: Metadata = { title: "Stok" };

const TYPE_LABELS = { IN: "Giriş", OUT: "Çıkış", TRANSFER: "Transfer", COUNT: "Sayım" } as const;
const TYPE_STYLES = {
  IN: "border-emerald-300 bg-emerald-50 text-emerald-800",
  OUT: "",
  TRANSFER: "border-sky-300 bg-sky-50 text-sky-800",
  COUNT: "border-amber-300 bg-amber-50 text-amber-800",
} as const;

export default async function StockPage() {
  let data: Awaited<ReturnType<typeof listStock>>;
  try {
    data = await listStock();
  } catch (error) {
    if (error instanceof ActionError) return <NoAccess text={error.message} />;
    throw error;
  }
  const today = dateToDateInput(new Date());
  const activeItems = data.items.filter((i) => i.active);
  const options: ItemOption[] = activeItems.map((i) => ({ id: i.id, name: i.name, unit: i.unit, byLocation: i.byLocation }));
  const locations = data.locations.map((l) => ({ id: l.id, name: l.name, active: l.active }));
  const categories = [...new Set(data.items.map((i) => i.category).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "tr"));
  const dialogs = { items: options, locations, projects: data.projects, today };

  return (
    <>
      <PageHeader
        title="Stok"
        description="Depodaki ve şantiyelerdeki malzemeler: ne kadar var, nereye gitti, hangi projede kullanıldı."
        actions={
          data.canManage && (
            <div className="flex flex-wrap gap-2">
              <MovementDialog kind="IN" variant="default" {...dialogs} />
              <MovementDialog kind="OUT" {...dialogs} />
              <MovementDialog kind="TRANSFER" {...dialogs} />
              <MovementDialog kind="COUNT" {...dialogs} />
              <ItemDialog categories={categories} />
            </div>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4">
        {data.items.length === 0 ? (
          <Card className="max-w-2xl">
            <CardContent className="grid gap-2 text-sm">
              <p className="font-medium">Henüz malzeme yok.</p>
              <p className="text-muted-foreground">
                1) “Malzeme ekle” ile stokta tutacağınız malzemeyi açın (ad, birim; isterseniz kritik stok miktarı). 2) “Giriş” ile gelen miktarı yazın; birim fiyat girerseniz stok değeri
                hesaplanır. 3) Şantiyeye gönderdiğinizde “Transfer”, kullanıldığında “Çıkış” girin. 4) Arada bir “Sayım” ile saydığınız miktarı yazın; fark kendiliğinden düzeltilir.
                Başlangıçta bir “Ana depo” vardır; şantiyeleri “Depo / şantiye ekle” ile ekleyin.
              </p>
              {data.canManage && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <ItemDialog categories={categories} />
                  <LocationDialog projects={data.projects} />
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="py-4">
              <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Figure label="Malzeme çeşidi" value={String(activeItems.length)} />
                <Figure label="Stok değeri" value={formatMoney(data.totalValue)} note="Ortalama alış fiyatıyla, KDV hariç" />
                <Figure label="Kritik stok" value={String(data.lowCount)} tone={data.lowCount ? "warn" : undefined} note={data.lowCount ? "Biten veya azalan malzeme" : "Uyarı yok"} />
                <Figure label="Depo / şantiye" value={String(data.locations.filter((l) => l.active).length)} />
              </CardContent>
            </Card>
            <StockTable
              rows={data.items.map((i) => ({
                id: i.id,
                code: i.code,
                name: i.name,
                category: i.category,
                unit: i.unit,
                active: i.active,
                total: i.total.toString(),
                minQuantity: i.minQuantity?.toString() ?? null,
                averageCost: i.averageCost?.toString() ?? null,
                value: i.value?.toString() ?? null,
                status: i.status,
                byLocation: i.byLocation,
              }))}
              locations={locations}
            />
          </>
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {data.recent.length > 0 && (
            <Card className="gap-0 pb-0">
              <CardHeader className="pb-4">
                <CardTitle>Son hareketler</CardTitle>
                <CardDescription>Son 30 giriş, çıkış, transfer ve sayım.</CardDescription>
              </CardHeader>
              <ul className="divide-y border-t text-sm">
                {data.recent.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-muted-foreground">{formatDateOnly(m.date)}</span>
                        <Badge variant="outline" className={TYPE_STYLES[m.type]}>
                          {TYPE_LABELS[m.type]}
                        </Badge>
                        <Link href={`/company/stock/${m.item.id}`} className="font-medium hover:underline">
                          {m.item.name}
                        </Link>
                      </span>
                      <span className="block text-xs text-muted-foreground">{[m.location.name, m.project?.name, m.counterparty, m.description, m.createdBy.name].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className={cn("ml-auto font-medium tabular-nums", Number(m.quantity) > 0 ? "text-emerald-700" : "")}>
                      {Number(m.quantity) > 0 ? "+" : "−"}
                      {formatNumber(m.quantity.abs(), 3)} {m.item.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Depolar ve şantiyeler</CardTitle>
              <CardDescription>Malzemenin durduğu yerler.</CardDescription>
            </CardHeader>
            <ul className="divide-y border-t text-sm">
              {data.locations.map((l) => (
                <li key={l.id} className={cn("flex items-center gap-2 px-4 py-2", !l.active && "opacity-50")}>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{l.name}</span>
                    <span className="block text-xs text-muted-foreground">{l.project ? `Şantiye · ${l.project.name}` : "Depo"}</span>
                  </span>
                  {data.canManage && <LocationDialog projects={data.projects} location={l} />}
                </li>
              ))}
            </ul>
            {data.canManage && (
              <div className="border-t p-3">
                <LocationDialog projects={data.projects} />
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
