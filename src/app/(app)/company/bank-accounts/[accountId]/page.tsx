import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Figure, NoAccess } from "@/components/purchasing/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { monthLabel } from "@/lib/cashflow/cashflow";
import { CURRENCY_LABELS } from "@/lib/expenses/labels";
import { dateToDateInput, decimalToInput, formatDateOnly, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ActionError } from "@/server/access";
import { getBankAccount } from "@/server/bank";
import { AccountDialog, DeleteAccountButton, DeleteTransactionButton, MovementDialog, ReconcileDialog, TransferDialog } from "../bank-panels";

export const metadata: Metadata = { title: "Banka hesabı" };

const TYPE_LABELS = { IN: "Giriş", OUT: "Çıkış", TRANSFER: "Virman", ADJUSTMENT: "Bakiye eşitleme" } as const;

export default async function BankAccountPage({ params }: PageProps<"/company/bank-accounts/[accountId]">) {
  const { accountId } = await params;
  let data: Awaited<ReturnType<typeof getBankAccount>>;
  try {
    data = await getBankAccount(accountId);
  } catch (error) {
    if (error instanceof ActionError) return <NoAccess text={error.message} />;
    throw error;
  }
  if (!data) notFound();
  const { account } = data;
  const cur = account.currency;
  const today = dateToDateInput(new Date());
  const money = (v: { toString(): string }) => formatMoney(v, cur);
  const totalIn = data.transactions.filter((t) => t.amount.isPositive()).reduce((s, t) => s.plus(t.amount), account.openingBalance.mul(0));
  const totalOut = data.transactions.filter((t) => t.amount.isNegative()).reduce((s, t) => s.minus(t.amount), account.openingBalance.mul(0));
  // dönüşümü sayfanın kendi monthLabel biçimine uydur ("2026-01" → ay numarası)
  const label = (month: string) => {
    const [y, m] = month.split("-").map(Number);
    return monthLabel(y * 12 + (m - 1));
  };

  return (
    <>
      <PageHeader
        title={account.name}
        description={[account.bank, account.branch, CURRENCY_LABELS[cur], account.iban].filter(Boolean).join(" · ")}
        actions={
          <Button asChild variant="ghost">
            <Link href="/company/bank-accounts">
              <ArrowLeftIcon />
              Tüm hesaplar
            </Link>
          </Button>
        }
      >
        {!account.active && (
          <Badge variant="secondary" className="mt-2">
            Pasif hesap
          </Badge>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4">
        <Card className="py-4">
          <CardContent className="grid gap-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Güncel bakiye</p>
                <p className={cn("text-3xl font-semibold tabular-nums", data.balance.isNegative() && "text-destructive")}>{money(data.balance)}</p>
              </div>
              <Figure label="Açılış bakiyesi" value={money(account.openingBalance)} note={formatDateOnly(account.openingDate)} />
              <Figure label="Toplam giren" value={money(totalIn)} />
              <Figure label="Toplam çıkan" value={money(totalOut)} />
            </div>
            {account.notes && <p className="text-sm text-muted-foreground">{account.notes}</p>}
            {data.canManage && (
              <div className="flex flex-wrap gap-2">
                <MovementDialog accountId={account.id} direction="IN" today={today} currency={cur} projects={data.projects} />
                <MovementDialog accountId={account.id} direction="OUT" today={today} currency={cur} projects={data.projects} />
                <TransferDialog accounts={[{ id: account.id, name: account.name, currency: cur }, ...data.others]} fromId={account.id} today={today} />
                <ReconcileDialog accountId={account.id} today={today} balance={data.balance.toString()} currency={cur} />
                <AccountDialog
                  accountId={account.id}
                  today={today}
                  initial={{
                    name: account.name,
                    bank: account.bank ?? "",
                    branch: account.branch ?? "",
                    iban: account.iban ?? "",
                    currency: cur,
                    openingBalance: decimalToInput(account.openingBalance),
                    openingDate: dateToDateInput(account.openingDate),
                    notes: account.notes ?? "",
                    sortOrder: String(account.sortOrder),
                    active: account.active,
                  }}
                />
                {data.transactions.length === 0 && <DeleteAccountButton accountId={account.id} />}
              </div>
            )}
          </CardContent>
        </Card>

        {data.months.length > 0 && (
          <Card className="gap-0 overflow-x-auto pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Aylık özet</CardTitle>
              <CardDescription>Her ay hesaba giren, çıkan ve ay sonu bakiyesi.</CardDescription>
            </CardHeader>
            <table className="w-full min-w-[480px] border-t text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Ay</th>
                  <th className="px-2 py-2 text-right font-medium">Giren</th>
                  <th className="px-2 py-2 text-right font-medium">Çıkan</th>
                  <th className="px-4 py-2 text-right font-medium">Ay sonu bakiye</th>
                </tr>
              </thead>
              <tbody>
                {data.months.map((m) => (
                  <tr key={m.month} className="border-b last:border-0">
                    <td className="px-4 py-2">{label(m.month)}</td>
                    <td className="px-2 py-2 text-right text-emerald-700 tabular-nums">{m.inflow.isZero() ? "—" : money(m.inflow)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{m.outflow.isZero() ? "—" : money(m.outflow)}</td>
                    <td className={cn("px-4 py-2 text-right font-medium tabular-nums", m.end.isNegative() && "text-destructive")}>{money(m.end)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4">
            <CardTitle>Hareketler</CardTitle>
            <CardDescription>En yeni üstte; sağdaki küçük rakam o hareketten sonraki bakiyedir.</CardDescription>
          </CardHeader>
          {data.transactions.length === 0 ? (
            <CardContent className="pb-6 text-sm text-muted-foreground">Henüz hareket yok.</CardContent>
          ) : (
            <ul className="divide-y border-t text-sm">
              {data.transactions.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{formatDateOnly(t.date)}</span>
                      <Badge variant="outline" className={cn(t.type === "ADJUSTMENT" && "border-amber-300 bg-amber-50 text-amber-800", t.type === "TRANSFER" && "border-sky-300 bg-sky-50 text-sky-800")}>
                        {TYPE_LABELS[t.type]}
                      </Badge>
                      {t.partner && (
                        <Link href={`/company/bank-accounts/${t.partner.id}`} className="text-xs text-primary hover:underline">
                          {t.amount.isNegative() ? "→" : "←"} {t.partner.name}
                        </Link>
                      )}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {[t.counterparty && !t.partner ? t.counterparty : null, t.description, t.project?.name, t.createdBy.name].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="ml-auto text-right">
                    <span className={cn("block font-medium tabular-nums", t.amount.isPositive() ? "text-emerald-700" : "text-foreground")}>
                      {t.amount.isPositive() ? "+" : "−"}
                      {money(t.amount.abs())}
                    </span>
                    <span className={cn("block text-[11px] tabular-nums text-muted-foreground", t.balance.isNegative() && "text-destructive")}>{money(t.balance)}</span>
                  </span>
                  {data.canManage && <DeleteTransactionButton transactionId={t.id} transfer={Boolean(t.transferGroupId)} />}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
