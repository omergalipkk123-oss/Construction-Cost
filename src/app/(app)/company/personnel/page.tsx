import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Figure, NoAccess } from "@/components/purchasing/shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  dateToDateInput,
  Decimal,
  formatMoney,
  formatNumber,
} from "@/lib/format";
import { cellLabel, shiftMonth } from "@/lib/personnel/payroll";
import { cn } from "@/lib/utils";
import { ActionError } from "@/server/access";
import { listPersonnel } from "@/server/personnel";
import {
  DailyAttendance,
  EmployeeDialog,
  PaymentDialog,
} from "./personnel-panels";

export const metadata: Metadata = { title: "Personel ve puantaj" };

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
const WEEKDAYS = ["Pz", "Pt", "Sa", "Ça", "Pe", "Cu", "Ct"];

export default async function PersonnelPage({
  searchParams,
}: PageProps<"/company/personnel">) {
  const sp = await searchParams;
  const ay =
    typeof sp.ay === "string" ? sp.ay : dateToDateInput(new Date()).slice(0, 7);
  const tarih = typeof sp.tarih === "string" ? sp.tarih : null;
  let data: Awaited<ReturnType<typeof listPersonnel>>;
  try {
    data = await listPersonnel(ay, tarih);
  } catch (error) {
    if (error instanceof ActionError) return <NoAccess text={error.message} />;
    throw error;
  }
  const today = dateToDateInput(new Date());
  const date = dateToDateInput(data.day);
  const [y, m] = data.month.split("-").map(Number);
  const days = Array.from({ length: data.daysInMonth }, (_, i) => i + 1);
  const active = data.employees.filter((e) => e.active);
  const payEmployees = active.map((e) => ({
    id: e.id,
    name: e.name,
    projectId: e.project?.id ?? null,
    balance: e.balance.toString(),
  }));
  const t = data.totals;
  const gridRows = data.employees.filter(
    (e) => e.active || Object.keys(e.grid).length > 0,
  );

  return (
    <>
      <PageHeader
        title="Personel ve puantaj"
        description="Çalışanlar, günlük puantaj (tam / yarım gün, mesai), hakediş, avans ve maaş ödemeleri, kalan borç."
        actions={
          data.canManage && (
            <div className="flex flex-wrap gap-2">
              <PaymentDialog
                employees={payEmployees}
                projects={data.projects}
                costItems={data.costItems}
                today={today}
              />
              <EmployeeDialog projects={data.projects} />
            </div>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4">
        {data.employees.length === 0 ? (
          <Card className="max-w-2xl">
            <CardContent className="grid gap-2 text-sm">
              <p className="font-medium">Henüz personel yok.</p>
              <p className="text-muted-foreground">
                1) “Personel ekle” ile çalışanı, yevmiyesini veya aylık maaşını
                ve çalıştığı şantiyeyi girin. 2) Her gün “Günlük puantaj”
                bölümünde kimin tam gün, yarım gün çalıştığını veya gelmediğini
                işaretleyin (telefondan da olur). 3) Avans ve maaşı “Ödeme gir”
                ile yazın. Program her çalışanın hakedişini ve kalan borcunu
                hesaplar.
              </p>
              {data.canManage && (
                <div className="pt-1">
                  <EmployeeDialog projects={data.projects} />
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="py-4">
              <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Figure label="Çalışan personel" value={String(t.active)} />
                <Figure
                  label={`${MONTHS[m - 1]} çalışılan gün`}
                  value={formatNumber(t.monthDays, 1)}
                  note="Tüm personel toplamı"
                />
                <Figure
                  label={`${MONTHS[m - 1]} hakediş`}
                  value={formatMoney(t.monthEarned)}
                  note={`Bu ay ödenen ${formatMoney(t.monthPaid)}`}
                />
                <Figure
                  label="Personele kalan borç"
                  value={formatMoney(t.owed)}
                  tone={t.owed.gt(0) ? "warn" : undefined}
                  note={
                    t.advance.gt(0)
                      ? `Fazla ödenen / avans ${formatMoney(t.advance)}`
                      : "Hakediş − ödenen"
                  }
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Günlük puantaj</CardTitle>
                <CardDescription>
                  Günü ve şantiyeyi seçin, her çalışan için Tam / Yarım /
                  Gelmedi işaretleyin, “Puantajı kaydet”e basın.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DailyAttendance
                  key={date}
                  date={date}
                  today={today}
                  projects={data.projects}
                  canEdit={data.canAttend}
                  rows={active.map((e) => ({
                    id: e.id,
                    name: e.name,
                    trade: e.trade,
                    projectId: e.day?.projectId ?? e.project?.id ?? null,
                    days: e.day?.days ? String(Number(e.day.days)) : null,
                    overtimeHours: e.day
                      ? String(Number(e.day.overtimeHours))
                      : "0",
                    note: e.day?.note ?? "",
                  }))}
                />
              </CardContent>
            </Card>

            <Card className="gap-0 pb-0">
              <CardHeader className="pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>
                      Aylık puantaj · {MONTHS[m - 1]} {y}
                    </CardTitle>
                    <CardDescription>
                      ✓ tam gün · ½ yarım gün · – gelmedi
                    </CardDescription>
                  </div>
                  <span className="flex gap-1">
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={`/company/personnel?ay=${shiftMonth(data.month, -1)}`}
                        aria-label="Önceki ay"
                      >
                        <ChevronLeftIcon />
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={`/company/personnel?ay=${shiftMonth(data.month, 1)}`}
                        aria-label="Sonraki ay"
                      >
                        <ChevronRightIcon />
                      </Link>
                    </Button>
                  </span>
                </div>
              </CardHeader>
              <div className="overflow-x-auto border-t">
                <table className="w-full text-xs">
                  <thead className="border-b text-muted-foreground">
                    <tr>
                      <th className="sticky left-0 bg-card px-3 py-1.5 text-left font-medium">
                        Personel
                      </th>
                      {days.map((d) => {
                        const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
                        return (
                          <th
                            key={d}
                            className={cn(
                              "min-w-[24px] px-0.5 py-1.5 text-center font-medium",
                              wd === 0 && "bg-muted/60",
                            )}
                          >
                            {d}
                            <span className="block text-[10px] font-normal">
                              {WEEKDAYS[wd]}
                            </span>
                          </th>
                        );
                      })}
                      <th className="px-2 py-1.5 text-right font-medium">
                        Gün
                      </th>
                      <th className="px-3 py-1.5 text-right font-medium">
                        Hakediş
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {gridRows.map((e) => (
                      <tr key={e.id} className="border-b last:border-0">
                        <td className="sticky left-0 bg-card px-3 py-1.5 whitespace-nowrap">
                          <Link
                            href={`/company/personnel/${e.id}`}
                            className="font-medium hover:underline"
                          >
                            {e.name}
                          </Link>
                        </td>
                        {days.map((d) => {
                          const v = e.grid[d];
                          const wd = new Date(
                            Date.UTC(y, m - 1, d),
                          ).getUTCDay();
                          return (
                            <td
                              key={d}
                              className={cn(
                                "px-0.5 py-1.5 text-center",
                                wd === 0 && "bg-muted/60",
                                v === "1" && "text-emerald-700",
                                v === "0" && "text-muted-foreground",
                              )}
                            >
                              {cellLabel(v ? new Decimal(v) : null)}
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5 text-right font-medium tabular-nums">
                          {formatNumber(e.month.days, 1)}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          {formatMoney(e.month.earned)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="gap-0 pb-0">
              <CardHeader className="pb-4">
                <CardTitle>Personel ve borç durumu</CardTitle>
                <CardDescription>
                  Hakediş tüm puantajdan, kalan = hakediş − ödenen. Eksi kalan
                  fazla ödeme / avanstır.
                </CardDescription>
              </CardHeader>
              <div className="overflow-x-auto border-t">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="border-b text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Personel</th>
                      <th className="px-2 py-2 text-right font-medium">
                        Ücret
                      </th>
                      <th className="px-2 py-2 text-right font-medium">
                        Toplam hakediş
                      </th>
                      <th className="px-2 py-2 text-right font-medium">
                        Ödenen
                      </th>
                      <th className="px-2 py-2 text-right font-medium">
                        Kalan
                      </th>
                      {data.canManage && <th className="px-4 py-2" />}
                    </tr>
                  </thead>
                  <tbody>
                    {data.employees.map((e) => (
                      <tr
                        key={e.id}
                        className={cn(
                          "border-b last:border-0",
                          !e.active && "opacity-50",
                        )}
                      >
                        <td className="px-4 py-2">
                          <Link
                            href={`/company/personnel/${e.id}`}
                            className="font-medium hover:underline"
                          >
                            {e.name}
                          </Link>
                          <span className="block text-xs text-muted-foreground">
                            {[
                              e.trade,
                              e.project?.name,
                              e.active ? null : "Çalışmıyor",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatMoney(e.wage)}
                          <span className="block text-xs text-muted-foreground">
                            {e.wageType === "DAILY" ? "günlük" : "aylık"}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatMoney(e.earned)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatMoney(e.paid)}
                        </td>
                        <td
                          className={cn(
                            "px-2 py-2 text-right font-medium tabular-nums",
                            e.balance.gt(0) && "text-amber-800",
                            e.balance.isNegative() && "text-sky-700",
                          )}
                        >
                          {formatMoney(e.balance)}
                        </td>
                        {data.canManage && (
                          <td className="px-4 py-2 text-right">
                            {e.active && (
                              <PaymentDialog
                                compact
                                employees={payEmployees}
                                employeeId={e.id}
                                projects={data.projects}
                                costItems={data.costItems}
                                today={today}
                              />
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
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
