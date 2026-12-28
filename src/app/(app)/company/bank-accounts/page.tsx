import type { Metadata } from "next";
import Link from "next/link";
import { LandmarkIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Figure, NoAccess } from "@/components/purchasing/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CURRENCY_LABELS } from "@/lib/expenses/labels";
import { dateToDateInput, formatDateOnly, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ActionError } from "@/server/access";
import { listBankAccounts } from "@/server/bank";
import { AccountDialog, TransferDialog } from "./bank-panels";

export const metadata: Metadata = { title: "Banka hesapları" };

export default async function BankAccountsPage() {
  let data: Awaited<ReturnType<typeof listBankAccounts>>;
  try {
    data = await listBankAccounts();
  } catch (error) {
    if (error instanceof ActionError) return <NoAccess text={error.message} />;
    throw error;
  }
  const today = dateToDateInput(new Date());
  const active = data.accounts.filter((a) => a.active);
  const monthIn = active.filter((a) => a.currency === "TRY").reduce((s, a) => s + Number(a.monthIn), 0);
  const monthOut = active.filter((a) => a.currency === "TRY").reduce((s, a) => s + Number(a.monthOut), 0);

  return (
    <>
      <PageHeader
        title="Banka hesapları"
        description="Şirketin banka hesapları ve kasası: her hesabın ayrı ayrı güncel bakiyesi, para girişleri, çıkışları ve hesaplar arası virman."
        actions={
          data.canManage && (
            <div className="flex flex-wrap gap-2">
              <TransferDialog accounts={active.map((a) => ({ id: a.id, name: a.name, currency: a.currency }))} today={today} />
              <AccountDialog today={today} />
            </div>
          )
        }
      />
      {data.accounts.length === 0 ? (
        <Card className="max-w-2xl">
          <CardContent className="grid gap-2 text-sm">
            <p className="font-medium">Henüz banka hesabı yok.</p>
            <p className="text-muted-foreground">
              1) “Hesap ekle” ile her banka hesabını (ve isterseniz kasayı) bugünkü bakiyesiyle açın. 2) Hesabın sayfasında para girişi ve çıkışlarını girin; hesaplar arası aktarma için
              “Virman” kullanın. 3) Arada bir bankanın gösterdiği bakiyeyi “Bakiyeyi eşitle” ile yazın; fark kendiliğinden düzeltilir. Her hareketi tek tek girmek zorunda değilsiniz: yalnız
              eşitleme yaparak da bakiyeleri güncel tutabilirsiniz.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          <Card className="py-4">
            <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Figure label="Toplam bakiye (TL karşılığı)" value={formatMoney(data.totalTry)} tone={data.totalTry.isNegative() ? "danger" : undefined} note={data.missingRate ? "Bazı döviz hesaplarının kuru yok; toplama girmedi" : "Döviz hesapları son kurla"} />
              <Figure label="Kullanımdaki hesap" value={String(active.length)} note={data.accounts.length > active.length ? `${data.accounts.length - active.length} pasif` : undefined} />
              <Figure label="Bu ay giren (TL hesaplar)" value={formatMoney(monthIn)} />
              <Figure label="Bu ay çıkan (TL hesaplar)" value={formatMoney(monthOut)} />
              {data.byCurrency.length > 1 && (
                <div className="col-span-2 flex flex-wrap gap-x-6 gap-y-1 text-sm sm:col-span-4">
                  {data.byCurrency.map((c) => (
                    <span key={c.currency}>
                      <span className="text-muted-foreground">{CURRENCY_LABELS[c.currency]} hesaplar: </span>
                      <span className="font-medium tabular-nums">{formatMoney(c.total, c.currency)}</span>
                    </span>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.accounts.map((a) => (
              <Link key={a.id} href={`/company/bank-accounts/${a.id}`} className="group rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                <Card className={cn("h-full gap-2 py-4 transition-shadow group-hover:shadow-md", !a.active && "opacity-60")}>
                  <CardContent className="grid gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <LandmarkIcon className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{a.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{[a.bank, a.branch].filter(Boolean).join(" · ") || "—"}</span>
                        </span>
                      </span>
                      <Badge variant="outline">{a.active ? CURRENCY_LABELS[a.currency] : "Pasif"}</Badge>
                    </div>
                    <p className={cn("text-2xl font-semibold tabular-nums", a.balance.isNegative() && "text-destructive")}>{formatMoney(a.balance, a.currency)}</p>
                    {a.currency !== "TRY" && a.balanceTry && <p className="-mt-1 text-xs text-muted-foreground">≈ {formatMoney(a.balanceTry)}</p>}
                    <p className="text-xs text-muted-foreground">
                      {a.count ? `${a.count} hareket · son ${formatDateOnly(a.lastDate)}` : `Açılış ${formatDateOnly(a.openingDate)}, henüz hareket yok`}
                      {!a.monthIn.isZero() || !a.monthOut.isZero() ? ` · bu ay +${formatMoney(a.monthIn, a.currency)} / −${formatMoney(a.monthOut, a.currency)}` : ""}
                    </p>
                    {a.iban && <p className="truncate font-mono text-[11px] text-muted-foreground">{a.iban}</p>}
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
