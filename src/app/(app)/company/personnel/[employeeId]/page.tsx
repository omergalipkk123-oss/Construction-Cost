import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, PhoneIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Figure, NoAccess } from "@/components/purchasing/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PAYMENT_METHOD_LABELS } from "@/lib/expenses/labels";
import {
  dateToDateInput,
  Decimal,
  decimalToInput,
  formatDateOnly,
  formatMoney,
  formatNumber,
} from "@/lib/format";
import { cellLabel, PAYMENT_TYPE_LABELS } from "@/lib/personnel/payroll";
import { cn } from "@/lib/utils";
import { ActionError } from "@/server/access";
import { getEmployee } from "@/server/personnel";
import {
  DeleteEmployeeButton,
  DeletePaymentButton,
  EmployeeDialog,
  PaymentDialog,
} from "../personnel-panels";

export const metadata: Metadata = { title: "Personel" };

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
const monthName = (k: string) =>
  `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`;

export default async function EmployeePage({
  params,
}: PageProps<"/company/personnel/[employeeId]">) {
  const { employeeId } = await params;
  let data: Awaited<ReturnType<typeof getEmployee>>;
  try {
    data = await getEmployee(employeeId);
  } catch (error) {
    if (error instanceof ActionError) return <NoAccess text={error.message} />;
    throw error;
  }
  if (!data) notFound();
  const e = data.employee;
  const today = dateToDateInput(new Date());
  const hasRecords = e.attendances.length > 0 || e.payments.length > 0;

  return (
    <>
      <PageHeader
        title={e.name}
        description={[
          e.trade,
          e.project?.name,
          `${e.wageType === "DAILY" ? "Yevmiye" : "Aylık maaş"} ${formatMoney(e.wage)}`,
          e.overtimeRate ? `mesai ${formatMoney(e.overtimeRate)} / saat` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <Button asChild variant="ghost">
            <Link href="/company/personnel">
              <ArrowLeftIcon />
              Tüm personel
            </Link>
          </Button>
        }
      >
        {!e.active && (
          <Badge variant="secondary" className="mt-2">
            Çalışmıyor
          </Badge>
        )}
      </PageHeader>
      <div className="grid grid-cols-1 gap-4">
        <Card className="py-4">
          <CardContent className="grid gap-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Figure
                label="Çalıştığı gün (toplam)"
                value={formatNumber(data.days, 1)}
              />
              <Figure label="Toplam hakediş" value={formatMoney(data.earned)} />
              <Figure label="Ödenen" value={formatMoney(data.paid)} />
              <Figure
                label="Kalan"
                value={formatMoney(data.balance)}
                tone={data.balance.gt(0) ? "warn" : undefined}
                note={
                  data.balance.isNegative()
                    ? "Fazla ödenmiş / avans"
                    : "Çalışana borcumuz"
                }
              />
            </div>
            {(e.phone || e.identityNo || e.startDate || e.notes) && (
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {e.phone && (
                  <a
                    href={`tel:${e.phone}`}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <PhoneIcon className="size-3.5" />
                    {e.phone}
                  </a>
                )}
                {e.identityNo && <span>T.C. {e.identityNo}</span>}
                {e.startDate && (
                  <span>İşe başlama {formatDateOnly(e.startDate)}</span>
                )}
                {e.notes && <span>{e.notes}</span>}
              </p>
            )}
            {data.canManage && (
              <div className="flex flex-wrap gap-2">
                {e.active && (
                  <PaymentDialog
                    employees={[
                      {
                        id: e.id,
                        name: e.name,
                        projectId: e.projectId,
                        balance: data.balance.toString(),
                      },
                    ]}
                    employeeId={e.id}
                    projects={data.projects}
                    costItems={data.costItems}
                    today={today}
                  />
                )}
                <EmployeeDialog
                  projects={data.projects}
                  employeeId={e.id}
                  initial={{
                    name: e.name,
                    phone: e.phone ?? "",
                    identityNo: e.identityNo ?? "",
                    trade: e.trade ?? "",
                    wageType: e.wageType,
                    wage: decimalToInput(e.wage),
                    overtimeRate: e.overtimeRate
                      ? decimalToInput(e.overtimeRate)
                      : "",
                    projectId: e.projectId ?? "",
                    startDate: e.startDate ? dateToDateInput(e.startDate) : "",
                    active: e.active,
                    notes: e.notes ?? "",
                  }}
                />
                {!hasRecords && <DeleteEmployeeButton employeeId={e.id} />}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Aylara göre</CardTitle>
              <CardDescription>
                Çalışılan gün, mesai, hakediş ve o ay yapılan ödemeler.
              </CardDescription>
            </CardHeader>
            {data.monthly.length === 0 ? (
              <CardContent className="pb-6 text-sm text-muted-foreground">
                Henüz puantaj yok.
              </CardContent>
            ) : (
              <div className="overflow-x-auto border-t">
                <table className="w-full text-sm">
                  <thead className="border-b text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Ay</th>
                      <th className="px-2 py-2 text-right font-medium">Gün</th>
                      <th className="px-2 py-2 text-right font-medium">
                        Mesai
                      </th>
                      <th className="px-2 py-2 text-right font-medium">
                        Hakediş
                      </th>
                      <th className="px-4 py-2 text-right font-medium">
                        Ödenen
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.monthly.map((r) => (
                      <tr key={r.month} className="border-b last:border-0">
                        <td className="px-4 py-2">
                          <Link
                            href={`/company/personnel?ay=${r.month}`}
                            className="hover:underline"
                          >
                            {monthName(r.month)}
                          </Link>
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatNumber(r.days, 1)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {r.overtime.gt(0)
                            ? `${formatNumber(r.overtime, 1)} sa`
                            : "—"}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatMoney(r.earned)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {r.paid.gt(0) ? formatMoney(r.paid) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Ödemeler</CardTitle>
              <CardDescription>
                Avans, maaş / yevmiye ve primler.
              </CardDescription>
            </CardHeader>
            {e.payments.length === 0 ? (
              <CardContent className="pb-6 text-sm text-muted-foreground">
                Henüz ödeme yok.
              </CardContent>
            ) : (
              <ul className="divide-y border-t text-sm">
                {e.payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">
                          {formatDateOnly(p.date)}
                        </span>
                        <Badge variant="outline">
                          {PAYMENT_TYPE_LABELS[p.type]}
                        </Badge>
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {[
                          PAYMENT_METHOD_LABELS[p.method],
                          p.project?.name,
                          p.expense?.costItem
                            ? `Maliyet: ${p.expense.costItem.code} ${p.expense.costItem.name}`
                            : null,
                          p.description,
                          p.createdBy.name,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className="ml-auto font-medium tabular-nums">
                      {formatMoney(p.amount)}
                    </span>
                    {data.canManage && (
                      <DeletePaymentButton
                        paymentId={p.id}
                        hasCost={Boolean(p.expense)}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4">
            <CardTitle>Puantaj kayıtları</CardTitle>
            <CardDescription>
              Son 60 gün; düzeltmek için Personel sayfasındaki günlük puantajdan
              o günü seçin.
            </CardDescription>
          </CardHeader>
          {e.attendances.length === 0 ? (
            <CardContent className="pb-6 text-sm text-muted-foreground">
              Henüz puantaj yok.
            </CardContent>
          ) : (
            <ul className="divide-y border-t text-sm">
              {e.attendances.slice(0, 60).map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center gap-x-3 px-4 py-1.5"
                >
                  <Link
                    href={`/company/personnel?tarih=${dateToDateInput(a.date)}`}
                    className="w-28 hover:underline"
                  >
                    {formatDateOnly(a.date)}
                  </Link>
                  <span
                    className={cn(
                      "w-16 font-medium",
                      Number(a.days) === 1 && "text-emerald-700",
                      Number(a.days) === 0 && "text-muted-foreground",
                    )}
                  >
                    {cellLabel(new Decimal(a.days.toString()))}{" "}
                    {Number(a.days) === 1
                      ? "tam"
                      : Number(a.days) === 0.5
                        ? "yarım"
                        : "gelmedi"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {[
                      Number(a.overtimeHours) > 0
                        ? `${formatNumber(a.overtimeHours, 1)} sa mesai`
                        : null,
                      a.project?.name,
                      a.createdBy.name,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
