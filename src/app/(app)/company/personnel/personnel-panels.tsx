"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BanknoteIcon,
  CheckCheckIcon,
  PencilIcon,
  Trash2Icon,
  UserPlusIcon,
} from "lucide-react";
import { Combobox } from "@/components/combobox";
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
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  addEmployeePaymentAction,
  deleteEmployeeAction,
  deleteEmployeePaymentAction,
  saveAttendanceAction,
  saveEmployeeAction,
} from "./actions";

type Option = { id: string; name: string };
type CostItems = Record<string, { id: string; code: string; name: string }[]>;
const codeDepth = (code: string) => code.split(".").length - 1;

// ─── Personel kartı ──────────────────────────────────────────────

export type EmployeeForm = {
  name: string;
  phone: string;
  identityNo: string;
  trade: string;
  wageType: "DAILY" | "MONTHLY";
  wage: string;
  overtimeRate: string;
  projectId: string;
  startDate: string;
  active: boolean;
  notes: string;
};
const EMPTY: EmployeeForm = {
  name: "",
  phone: "",
  identityNo: "",
  trade: "",
  wageType: "DAILY",
  wage: "",
  overtimeRate: "",
  projectId: "",
  startDate: "",
  active: true,
  notes: "",
};

export function EmployeeDialog({
  projects,
  employeeId,
  initial,
}: {
  projects: Option[];
  employeeId?: string;
  initial?: EmployeeForm;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<EmployeeForm>(initial ?? EMPTY);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<EmployeeForm>) =>
    setF((v) => ({ ...v, ...patch }));
  return (
    <>
      {employeeId ? (
        <Button
          variant="outline"
          onClick={() => (reset(), setF(initial ?? EMPTY), setOpen(true))}
        >
          <PencilIcon />
          Düzenle
        </Button>
      ) : (
        <Button
          variant="outline"
          onClick={() => (reset(), setF(EMPTY), setOpen(true))}
        >
          <UserPlusIcon />
          Personel ekle
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {employeeId ? "Personeli düzenle" : "Yeni personel"}
            </DialogTitle>
            <DialogDescription>
              İşçi, usta, şoför … Yevmiyeli veya aylık maaşlı olabilir; hakediş
              puantajdan hesaplanır.
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              id="em-name"
              label="Ad soyad"
              required
              error={fieldErrors.name}
              className="sm:col-span-2"
            >
              <Input
                id="em-name"
                value={f.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            </FormField>
            <FormField
              id="em-trade"
              label="Görevi"
              hint="ör. kalıpçı, demirci, şoför"
            >
              <Input
                id="em-trade"
                value={f.trade}
                onChange={(e) => set({ trade: e.target.value })}
              />
            </FormField>
            <FormField id="em-phone" label="Telefon">
              <Input
                id="em-phone"
                type="tel"
                value={f.phone}
                onChange={(e) => set({ phone: e.target.value })}
              />
            </FormField>
            <FormField id="em-type" label="Ücret türü" required>
              <NativeSelect
                id="em-type"
                value={f.wageType}
                onChange={(e) =>
                  set({ wageType: e.target.value as EmployeeForm["wageType"] })
                }
              >
                <option value="DAILY">Yevmiye (günlük)</option>
                <option value="MONTHLY">Aylık maaş</option>
              </NativeSelect>
            </FormField>
            <FormField
              id="em-wage"
              label={
                f.wageType === "DAILY" ? "Yevmiye (TL)" : "Aylık maaş (TL)"
              }
              required
              error={fieldErrors.wage}
              hint={
                f.wageType === "MONTHLY"
                  ? "30 gün üzerinden günlüğe bölünür"
                  : undefined
              }
            >
              <Input
                id="em-wage"
                inputMode="decimal"
                value={f.wage}
                onChange={(e) => set({ wage: e.target.value })}
              />
            </FormField>
            <FormField
              id="em-ot"
              label="Saatlik mesai ücreti (TL)"
              error={fieldErrors.overtimeRate}
              hint="Boşsa mesai ücrete eklenmez"
            >
              <Input
                id="em-ot"
                inputMode="decimal"
                value={f.overtimeRate}
                onChange={(e) => set({ overtimeRate: e.target.value })}
              />
            </FormField>
            <FormField id="em-project" label="Çalıştığı şantiye">
              <NativeSelect
                id="em-project"
                value={f.projectId}
                onChange={(e) => set({ projectId: e.target.value })}
              >
                <option value="">—</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              id="em-start"
              label="İşe başlama"
              error={fieldErrors.startDate}
            >
              <Input
                id="em-start"
                type="date"
                value={f.startDate}
                onChange={(e) => set({ startDate: e.target.value })}
              />
            </FormField>
            <FormField id="em-id" label="T.C. kimlik no">
              <Input
                id="em-id"
                inputMode="numeric"
                value={f.identityNo}
                onChange={(e) => set({ identityNo: e.target.value })}
              />
            </FormField>
            <FormField id="em-notes" label="Not" className="sm:col-span-2">
              <Input
                id="em-notes"
                value={f.notes}
                onChange={(e) => set({ notes: e.target.value })}
              />
            </FormField>
            {employeeId && (
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Checkbox
                  checked={f.active}
                  onCheckedChange={(v) => set({ active: v === true })}
                />
                Çalışıyor (işten ayrıldıysa işareti kaldırın; puantaj listesinde
                görünmez)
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
                  () => saveEmployeeAction(employeeId ?? null, f),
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

export function DeleteEmployeeButton({ employeeId }: { employeeId: string }) {
  const { run, error, pending } = useAction();
  const router = useRouter();
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        variant="outline"
        className="text-destructive"
        disabled={pending}
        onClick={() =>
          confirm("Personel silinsin mi?") &&
          run(
            () => deleteEmployeeAction(employeeId),
            () => router.push("/company/personnel"),
          )
        }
      >
        <Trash2Icon />
        Sil
      </Button>
      <FormError message={error} />
    </span>
  );
}

// ─── Ödeme (avans, maaş) ─────────────────────────────────────────

export function PaymentDialog({
  employees,
  employeeId,
  projects,
  costItems,
  today,
  compact = false,
}: {
  employees: {
    id: string;
    name: string;
    projectId: string | null;
    balance: string;
  }[];
  employeeId?: string;
  projects: Option[];
  costItems: CostItems;
  today: string;
  compact?: boolean;
}) {
  const empty = () => {
    const e = employees.find((x) => x.id === (employeeId ?? employees[0]?.id));
    return {
      employeeId: e?.id ?? "",
      date: today,
      type: "SALARY",
      amount: "",
      method: "CASH",
      projectId: e?.projectId ?? "",
      toCost: false,
      costItemId: "",
      description: "",
    };
  };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<ReturnType<typeof empty>>) =>
    setF((v) => ({ ...v, ...patch }));
  const emp = employees.find((e) => e.id === f.employeeId);
  if (employees.length === 0) return null;
  return (
    <>
      <Button
        size={compact ? "sm" : "default"}
        variant="outline"
        onClick={() => (reset(), setF(empty()), setOpen(true))}
      >
        <BanknoteIcon />
        {compact ? "Ödeme" : "Ödeme gir"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Personel ödemesi</DialogTitle>
            <DialogDescription>
              Avans, maaş / yevmiye veya prim. Kalan borçtan düşülür.
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              id="ep-emp"
              label="Personel"
              required
              className="sm:col-span-2"
              hint={
                emp
                  ? `Kalan: ${formatMoney(emp.balance)}${Number(emp.balance) < 0 ? " (fazla ödenmiş / avans)" : ""}`
                  : undefined
              }
            >
              <NativeSelect
                id="ep-emp"
                value={f.employeeId}
                disabled={Boolean(employeeId)}
                onChange={(e) => {
                  const next = employees.find((x) => x.id === e.target.value);
                  set({
                    employeeId: e.target.value,
                    projectId: next?.projectId ?? "",
                    costItemId: "",
                  });
                }}
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="ep-type" label="Ödeme türü" required>
              <NativeSelect
                id="ep-type"
                value={f.type}
                onChange={(e) => set({ type: e.target.value })}
              >
                <option value="SALARY">Maaş / yevmiye</option>
                <option value="ADVANCE">Avans</option>
                <option value="OTHER">Prim / diğer</option>
              </NativeSelect>
            </FormField>
            <FormField
              id="ep-date"
              label="Tarih"
              required
              error={fieldErrors.date}
            >
              <Input
                id="ep-date"
                type="date"
                value={f.date}
                max={today}
                onChange={(e) => set({ date: e.target.value })}
              />
            </FormField>
            <FormField
              id="ep-amount"
              label="Tutar (TL)"
              required
              error={fieldErrors.amount}
            >
              <Input
                id="ep-amount"
                inputMode="decimal"
                value={f.amount}
                onChange={(e) => set({ amount: e.target.value })}
              />
            </FormField>
            <FormField id="ep-method" label="Nasıl ödendi">
              <NativeSelect
                id="ep-method"
                value={f.method}
                onChange={(e) => set({ method: e.target.value })}
              >
                <option value="CASH">Nakit</option>
                <option value="BANK_TRANSFER">Havale / EFT</option>
              </NativeSelect>
            </FormField>
            <FormField id="ep-project" label="Proje" className="sm:col-span-2">
              <NativeSelect
                id="ep-project"
                value={f.projectId}
                onChange={(e) =>
                  set({ projectId: e.target.value, costItemId: "" })
                }
              >
                <option value="">—</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <div className="grid gap-2 rounded-md border p-3 sm:col-span-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={f.toCost}
                  disabled={!f.projectId}
                  onCheckedChange={(v) => set({ toCost: v === true })}
                />
                Projeye işçilik maliyeti olarak yaz (harcamalara ödenmiş kayıt
                olarak girer)
              </label>
              {f.toCost && f.projectId && (
                <FormField
                  id="ep-item"
                  label="Maliyet kalemi"
                  required
                  error={fieldErrors.costItemId}
                >
                  <Combobox
                    id="ep-item"
                    options={(costItems[f.projectId] ?? []).map((i) => ({
                      value: i.id,
                      label: `${i.code} ${i.name}`,
                      indent: codeDepth(i.code),
                    }))}
                    value={f.costItemId || null}
                    onChange={(v) => set({ costItemId: v ?? "" })}
                    placeholder="Kalem seçin (ör. işçilik)"
                  />
                </FormField>
              )}
              {!f.projectId && (
                <p className="text-xs text-muted-foreground">
                  Maliyet yazmak için proje seçin.
                </p>
              )}
            </div>
            <FormField id="ep-desc" label="Açıklama" className="sm:col-span-2">
              <Input
                id="ep-desc"
                value={f.description}
                onChange={(e) => set({ description: e.target.value })}
                placeholder="ör. Ocak ayı"
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                if (f.toCost && !f.costItemId)
                  return alert(
                    "Maliyet kalemini seçin veya “Projeye işçilik maliyeti olarak yaz” işaretini kaldırın.",
                  );
                run(
                  () =>
                    addEmployeePaymentAction({
                      ...f,
                      costItemId: f.toCost ? f.costItemId : "",
                    }),
                  () => setOpen(false),
                );
              }}
            >
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeletePaymentButton({
  paymentId,
  hasCost,
}: {
  paymentId: string;
  hasCost: boolean;
}) {
  const { run, error, pending } = useAction();
  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        className="text-destructive"
        aria-label="Ödemeyi sil"
        disabled={pending}
        onClick={() =>
          confirm(
            hasCost
              ? "Ödeme ve projedeki işçilik maliyeti kaydı silinsin mi?"
              : "Ödeme silinsin mi?",
          ) && run(() => deleteEmployeePaymentAction(paymentId))
        }
      >
        <Trash2Icon />
      </Button>
      <FormError message={error} />
    </>
  );
}

// ─── Günlük puantaj (telefondan) ─────────────────────────────────

type DayRow = {
  id: string;
  name: string;
  trade: string | null;
  projectId: string | null;
  days: string | null;
  overtimeHours: string;
  note: string;
};

const CHOICES = [
  { v: "1", label: "Tam" },
  { v: "0.5", label: "Yarım" },
  { v: "0", label: "Gelmedi" },
] as const;

export function DailyAttendance({
  date,
  today,
  rows,
  projects,
  canEdit,
}: {
  date: string;
  today: string;
  rows: DayRow[];
  projects: Option[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState("");
  const [values, setValues] = useState<
    Record<string, { days: string | null; overtimeHours: string; note: string }>
  >(() =>
    Object.fromEntries(
      rows.map((r) => [
        r.id,
        {
          days: r.days,
          overtimeHours: r.overtimeHours === "0" ? "" : r.overtimeHours,
          note: r.note,
        },
      ]),
    ),
  );
  const [saved, setSaved] = useState<string | null>(null);
  const { run, error, pending } = useAction();
  const visible = rows.filter((r) => !projectId || r.projectId === projectId);
  const set = (
    id: string,
    patch: Partial<{
      days: string | null;
      overtimeHours: string;
      note: string;
    }>,
  ) => (
    setSaved(null),
    setValues((v) => ({ ...v, [id]: { ...v[id], ...patch } }))
  );
  const marked = visible.filter(
    (r) => values[r.id]?.days === "1" || values[r.id]?.days === "0.5",
  ).length;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <FormField id="da-date" label="Gün">
          <Input
            id="da-date"
            type="date"
            value={date}
            max={today}
            onChange={(e) =>
              e.target.value &&
              router.push(`/company/personnel?tarih=${e.target.value}`)
            }
            className="w-[170px]"
          />
        </FormField>
        <FormField id="da-project" label="Şantiye">
          <NativeSelect
            id="da-project"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-[220px]"
          >
            <option value="">Tüm personel</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        {canEdit && visible.length > 0 && (
          <Button
            variant="outline"
            onClick={() => visible.forEach((r) => set(r.id, { days: "1" }))}
          >
            <CheckCheckIcon />
            Hepsi tam gün
          </Button>
        )}
      </div>
      <FormError message={error} />
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Bu şantiyede çalışan personel yok.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {visible.map((r) => {
            const v = values[r.id];
            return (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-2 px-3 py-2"
              >
                <span className="min-w-[140px] flex-1">
                  <span className="font-medium">{r.name}</span>
                  {r.trade && (
                    <span className="block text-xs text-muted-foreground">
                      {r.trade}
                    </span>
                  )}
                </span>
                <span
                  className="flex gap-1"
                  role="group"
                  aria-label={`${r.name} puantaj`}
                >
                  {CHOICES.map((c) => (
                    <Button
                      key={c.v}
                      size="sm"
                      variant={v?.days === c.v ? "default" : "outline"}
                      className={cn(
                        v?.days === c.v &&
                          c.v === "0" &&
                          "bg-slate-600 hover:bg-slate-700",
                      )}
                      disabled={!canEdit}
                      aria-pressed={v?.days === c.v}
                      onClick={() =>
                        set(r.id, { days: v?.days === c.v ? null : c.v })
                      }
                    >
                      {c.label}
                    </Button>
                  ))}
                </span>
                <Input
                  aria-label={`${r.name} mesai saati`}
                  inputMode="decimal"
                  placeholder="Mesai sa."
                  value={v?.overtimeHours ?? ""}
                  disabled={!canEdit || !v?.days || v.days === "0"}
                  onChange={(e) => set(r.id, { overtimeHours: e.target.value })}
                  className="w-[92px]"
                />
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && visible.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={pending}
            onClick={() =>
              run(
                () =>
                  saveAttendanceAction({
                    date,
                    projectId,
                    entries: visible.map((r) => ({
                      employeeId: r.id,
                      days: values[r.id]?.days ?? "",
                      overtimeHours: values[r.id]?.overtimeHours ?? "",
                      note: values[r.id]?.note ?? "",
                    })),
                  }),
                () => setSaved(`Kaydedildi: ${marked} kişi çalıştı.`),
              )
            }
          >
            Puantajı kaydet
          </Button>
          {saved && <span className="text-sm text-emerald-700">{saved}</span>}
          <span className="text-xs text-muted-foreground">
            Bir düğmeye ikinci kez basmak seçimi kaldırır.
          </span>
        </div>
      )}
    </div>
  );
}
