import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Figure, NoAccess } from "@/components/purchasing/shared";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { dateToDateInput, decimalToInput, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ActionError } from "@/server/access";
import { listCheques } from "@/server/cheques";
import { ChequeDialog, ChequeTable, type ChequeRow } from "./cheque-panels";

export const metadata: Metadata = { title: "Çek / senet" };

const MONTHS = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];
const iso = (d: Date | null) => (d ? dateToDateInput(d) : null);

export default async function ChequesPage() {
  let data: Awaited<ReturnType<typeof listCheques>>;
  try {
    data = await listCheques();
  } catch (error) {
    if (error instanceof ActionError) return <NoAccess text={error.message} />;
    throw error;
  }
  const today = dateToDateInput(data.today);
  const s = data.summary;
  const rows: ChequeRow[] = [
    ...data.cheques.map((c) => ({
      id: c.id,
      source: "OWN" as const,
      direction: c.direction,
      kind: c.kind,
      number: c.number,
      bank: c.bank,
      branch: c.branch,
      drawer: c.drawer,
      counterparty: c.counterparty,
      amount: c.amount.toString(),
      currency: c.currency,
      amountTry: c.amountTry?.toString() ?? null,
      issueDate: iso(c.issueDate),
      dueDate: iso(c.dueDate)!,
      status: c.status,
      statusDate: iso(c.statusDate),
      endorsedTo: c.endorsedTo,
      project: c.project,
      note: c.note,
      bankAccount: c.bankTransaction?.account.name ?? null,
      nextStatuses: c.nextStatuses,
      open: c.open,
      link: null,
      unit: null,
      form: {
        direction: c.direction,
        kind: c.kind,
        number: c.number ?? "",
        bank: c.bank ?? "",
        branch: c.branch ?? "",
        drawer: c.drawer ?? "",
        counterparty: c.counterparty,
        amount: decimalToInput(c.amount),
        currency: c.currency,
        issueDate: iso(c.issueDate) ?? "",
        dueDate: iso(c.dueDate)!,
        projectId: c.projectId ?? "",
        note: c.note ?? "",
      },
    })),
    ...data.fromSales.map((x) => ({
      id: x.id,
      source: "SALE" as const,
      direction: "RECEIVED" as const,
      kind: x.kind,
      number: x.number,
      bank: x.bank,
      branch: null,
      drawer: null,
      counterparty: x.counterparty,
      amount: x.amount.toString(),
      currency: x.currency,
      amountTry: x.amountTry.toString(),
      issueDate: null,
      dueDate: iso(x.dueDate)!,
      status: x.status,
      statusDate: null,
      endorsedTo: null,
      project: x.project,
      note: null,
      bankAccount: null,
      nextStatuses: [],
      open: x.status === "PORTFOLIO",
      link: `/projects/${x.project.id}/collections`,
      unit: x.unit,
      form: null,
    })),
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const hasAny = rows.length > 0;

  return (
    <>
      <PageHeader
        title="Çek / senet"
        description="Alınan ve verilen çek / senetler: vadeleri, durumları ve önümüzdeki aylarda tahsil edilecek / ödenecek tutarlar."
        actions={
          data.canManage && (
            <div className="flex flex-wrap gap-2">
              <ChequeDialog direction="RECEIVED" projects={data.projects} />
              <ChequeDialog direction="GIVEN" projects={data.projects} />
            </div>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4">
        {!hasAny ? (
          <Card className="max-w-2xl">
            <CardContent className="grid gap-2 text-sm">
              <p className="font-medium">Henüz çek / senet yok.</p>
              <p className="text-muted-foreground">
                Aldığınız çek / senetleri “Alınan çek / senet”, tedarikçiye /
                taşerona verdiklerinizi “Verilen çek / senet” ile girin. Vadesi
                gelince “Durum” düğmesiyle tahsil edildi / ödendi, bankaya
                verildi, ciro edildi veya karşılıksız olarak işaretleyin;
                isterseniz tutar banka hesabına da işlenir. Daire satışında
                alınan çekler projenin Tahsilatlar ekranından girilir ve burada
                da görünür.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="py-4">
              <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Figure
                  label="Portföydeki alınan"
                  value={formatMoney(s.receivedOpen)}
                  note={`${s.receivedCount} adet · tahsil edilecek`}
                />
                <Figure
                  label="Ödenecek verilen"
                  value={formatMoney(s.givenOpen)}
                  note={`${s.givenCount} adet`}
                />
                <Figure
                  label="Vadesi geçen"
                  value={formatMoney(s.overdueReceived.plus(s.overdueGiven))}
                  tone={
                    s.overdueReceived.plus(s.overdueGiven).gt(0)
                      ? "danger"
                      : undefined
                  }
                  note={`Alınan ${formatMoney(s.overdueReceived)} · verilen ${formatMoney(s.overdueGiven)}`}
                />
                <Figure
                  label="30 gün içinde"
                  value={`+${formatMoney(s.next30In)} / −${formatMoney(s.next30Out)}`}
                  note="Tahsil edilecek / ödenecek"
                />
              </CardContent>
            </Card>
            {s.missingRate > 0 && (
              <p className="text-xs text-amber-800">
                {s.missingRate} dövizli çekin kuru girilmemiş; toplamlara
                katılmadı (Ayarlar → Döviz kurları).
              </p>
            )}

            <ChequeTable
              rows={rows}
              projects={data.projects}
              accounts={data.accounts}
              today={today}
              canManage={data.canManage}
            />

            <Card className="gap-0 pb-0">
              <CardHeader className="pb-4">
                <CardTitle>Vade takvimi</CardTitle>
                <CardDescription>
                  Açık çek / senetlerin aylara göre toplamı (TL). Vadesi
                  geçenler bu aya eklendi.
                </CardDescription>
              </CardHeader>
              <div className="overflow-x-auto border-t">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="border-b text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Ay</th>
                      <th className="px-2 py-2 text-right font-medium">
                        Tahsil edilecek
                      </th>
                      <th className="px-2 py-2 text-right font-medium">
                        Ödenecek
                      </th>
                      <th className="px-4 py-2 text-right font-medium">Fark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.calendar.rows.map((r) => (
                      <tr key={r.month} className="border-b last:border-0">
                        <td className="px-4 py-2">
                          {MONTHS[r.date.getUTCMonth()]}{" "}
                          {r.date.getUTCFullYear()}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums text-emerald-700">
                          {r.incoming.gt(0) ? formatMoney(r.incoming) : "—"}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {r.outgoing.gt(0) ? formatMoney(r.outgoing) : "—"}
                        </td>
                        <td
                          className={cn(
                            "px-4 py-2 text-right font-medium tabular-nums",
                            r.net.isNegative() && "text-destructive",
                          )}
                        >
                          {r.net.isZero() ? "—" : formatMoney(r.net)}
                        </td>
                      </tr>
                    ))}
                    {(data.calendar.later.incoming.gt(0) ||
                      data.calendar.later.outgoing.gt(0)) && (
                      <tr className="text-muted-foreground">
                        <td className="px-4 py-2">Daha sonra</td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatMoney(data.calendar.later.incoming)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatMoney(data.calendar.later.outgoing)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {formatMoney(
                            data.calendar.later.incoming.minus(
                              data.calendar.later.outgoing,
                            ),
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
