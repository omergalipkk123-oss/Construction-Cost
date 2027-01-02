"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  PencilIcon,
  RefreshCcwIcon,
  Trash2Icon,
} from "lucide-react";
import { FormError, FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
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
import {
  dueState,
  STATUS_LABELS,
  type ChequeStatus,
  type Direction,
} from "@/lib/cheques/cheques";
import { formatDateOnly, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  deleteChequeAction,
  saveChequeAction,
  setChequeStateAction,
} from "./actions";

type Option = { id: string; name: string };
type Account = { id: string; name: string; currency: string };

export type ChequeForm = {
  direction: Direction;
  kind: "CHEQUE" | "NOTE";
  number: string;
  bank: string;
  branch: string;
  drawer: string;
  counterparty: string;
  amount: string;
  currency: string;
  issueDate: string;
  dueDate: string;
  projectId: string;
  note: string;
};

const emptyForm = (direction: Direction): ChequeForm => ({
  direction,
  kind: "CHEQUE",
  number: "",
  bank: "",
  branch: "",
  drawer: "",
  counterparty: "",
  amount: "",
  currency: "TRY",
  issueDate: "",
  dueDate: "",
  projectId: "",
  note: "",
});

export function ChequeDialog({
  direction,
  projects,
  chequeId,
  initial,
}: {
  direction: Direction;
  projects: Option[];
  chequeId?: string;
  initial?: ChequeForm;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<ChequeForm>(initial ?? emptyForm(direction));
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<ChequeForm>) => setF((v) => ({ ...v, ...patch }));
  const received = f.direction === "RECEIVED";
  return (
    <>
      {chequeId ? (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Düzenle"
          onClick={() => (
            reset(),
            setF(initial ?? emptyForm(direction)),
            setOpen(true)
          )}
        >
          <PencilIcon />
        </Button>
      ) : (
        <Button
          variant={direction === "RECEIVED" ? "default" : "outline"}
          onClick={() => (reset(), setF(emptyForm(direction)), setOpen(true))}
        >
          {direction === "RECEIVED" ? (
            <ArrowDownLeftIcon />
          ) : (
            <ArrowUpRightIcon />
          )}
          {direction === "RECEIVED"
            ? "Alınan çek / senet"
            : "Verilen çek / senet"}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {chequeId
                ? "Çek / senedi düzenle"
                : received
                  ? "Alınan çek / senet"
                  : "Verilen çek / senet"}
            </DialogTitle>
            <DialogDescription>
              {received
                ? "Müşteriden veya başka bir firmadan aldığınız çek / senet. Daire satışında alınan çekleri projenin Tahsilatlar ekranından girin; burada da listelenir."
                : "Tedarikçiye, taşerona verdiğiniz çek / senet. Vadesinde ödendi olarak işaretleyin."}
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="cq-kind" label="Tür" required>
              <NativeSelect
                id="cq-kind"
                value={f.kind}
                onChange={(e) =>
                  set({ kind: e.target.value as ChequeForm["kind"] })
                }
              >
                <option value="CHEQUE">Çek</option>
                <option value="NOTE">Senet</option>
              </NativeSelect>
            </FormField>
            <FormField
              id="cq-no"
              label={f.kind === "CHEQUE" ? "Çek no" : "Senet no"}
              error={fieldErrors.number}
            >
              <Input
                id="cq-no"
                value={f.number}
                onChange={(e) => set({ number: e.target.value })}
              />
            </FormField>
            <FormField
              id="cq-party"
              label={received ? "Kimden alındı" : "Kime verildi"}
              required
              error={fieldErrors.counterparty}
              className="sm:col-span-2"
            >
              <Input
                id="cq-party"
                value={f.counterparty}
                onChange={(e) => set({ counterparty: e.target.value })}
              />
            </FormField>
            <FormField
              id="cq-amount"
              label="Tutar"
              required
              error={fieldErrors.amount}
            >
              <Input
                id="cq-amount"
                inputMode="decimal"
                value={f.amount}
                onChange={(e) => set({ amount: e.target.value })}
              />
            </FormField>
            <FormField id="cq-cur" label="Para birimi">
              <NativeSelect
                id="cq-cur"
                value={f.currency}
                onChange={(e) => set({ currency: e.target.value })}
              >
                <option value="TRY">TL</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </NativeSelect>
            </FormField>
            <FormField
              id="cq-due"
              label="Vade"
              required
              error={fieldErrors.dueDate}
            >
              <Input
                id="cq-due"
                type="date"
                value={f.dueDate}
                onChange={(e) => set({ dueDate: e.target.value })}
              />
            </FormField>
            <FormField
              id="cq-issue"
              label="Düzenleme tarihi"
              error={fieldErrors.issueDate}
            >
              <Input
                id="cq-issue"
                type="date"
                value={f.issueDate}
                onChange={(e) => set({ issueDate: e.target.value })}
              />
            </FormField>
            {f.kind === "CHEQUE" && (
              <>
                <FormField id="cq-bank" label="Banka">
                  <Input
                    id="cq-bank"
                    value={f.bank}
                    onChange={(e) => set({ bank: e.target.value })}
                  />
                </FormField>
                <FormField id="cq-branch" label="Şube">
                  <Input
                    id="cq-branch"
                    value={f.branch}
                    onChange={(e) => set({ branch: e.target.value })}
                  />
                </FormField>
              </>
            )}
            {received && (
              <FormField
                id="cq-drawer"
                label={f.kind === "CHEQUE" ? "Keşideci (çeki yazan)" : "Borçlu"}
                hint="Ciro ile geldiyse asıl yazan kişi / firma"
                className="sm:col-span-2"
              >
                <Input
                  id="cq-drawer"
                  value={f.drawer}
                  onChange={(e) => set({ drawer: e.target.value })}
                />
              </FormField>
            )}
            <FormField id="cq-project" label="İlgili proje">
              <NativeSelect
                id="cq-project"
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
            <FormField id="cq-note" label="Not">
              <Input
                id="cq-note"
                value={f.note}
                onChange={(e) => set({ note: e.target.value })}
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
                  () => saveChequeAction(chequeId ?? null, f),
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

export function StatusDialog({
  row,
  accounts,
  today,
}: {
  row: ChequeRow;
  accounts: Account[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<ChequeStatus>(row.nextStatuses[0]);
  const [date, setDate] = useState(today);
  const [endorsedTo, setEndorsedTo] = useState("");
  const [toBank, setToBank] = useState(false);
  const sameCurrency = accounts.filter((a) => a.currency === row.currency);
  const [accountId, setAccountId] = useState(sameCurrency[0]?.id ?? "");
  const { run, error, fieldErrors, pending, reset } = useAction();
  const labels = STATUS_LABELS[row.direction];
  const clearing = status === "CLEARED";
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => (
          reset(),
          setStatus(row.nextStatuses[0]),
          setDate(today),
          setEndorsedTo(""),
          setToBank(false),
          setOpen(true)
        )}
      >
        <RefreshCcwIcon />
        Durum
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Durumu değiştir</DialogTitle>
            <DialogDescription>
              {row.counterparty} · {formatMoney(row.amount, row.currency)} ·
              vade {formatDateOnly(row.dueDate)}. Şu an: {labels[row.status]}.
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3">
            <FormField id="cs-status" label="Yeni durum" required>
              <NativeSelect
                id="cs-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ChequeStatus)}
              >
                {row.nextStatuses.map((s) => (
                  <option key={s} value={s}>
                    {s === "PORTFOLIO" && row.status !== "PORTFOLIO"
                      ? `Geri al: ${labels.PORTFOLIO}`
                      : labels[s]}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              id="cs-date"
              label="Tarih"
              required
              error={fieldErrors.date}
            >
              <Input
                id="cs-date"
                type="date"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
            </FormField>
            {status === "ENDORSED" && (
              <FormField
                id="cs-to"
                label="Kime ciro edildi"
                required
                error={fieldErrors.endorsedTo}
              >
                <Input
                  id="cs-to"
                  value={endorsedTo}
                  onChange={(e) => setEndorsedTo(e.target.value)}
                  placeholder="ör. demir tedarikçisi"
                />
              </FormField>
            )}
            {clearing && (
              <div className="grid gap-2 rounded-md border p-3">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={toBank}
                    onCheckedChange={(v) => setToBank(v === true)}
                    disabled={sameCurrency.length === 0}
                  />
                  {row.direction === "RECEIVED"
                    ? "Banka hesabına giriş olarak işle"
                    : "Banka hesabından çıkış olarak işle"}
                </label>
                {sameCurrency.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {row.currency} para biriminde banka hesabı yok.
                  </p>
                ) : (
                  toBank && (
                    <NativeSelect
                      aria-label="Banka hesabı"
                      value={accountId}
                      onChange={(e) => setAccountId(e.target.value)}
                    >
                      {sameCurrency.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </NativeSelect>
                  )
                )}
              </div>
            )}
            {row.status === "CLEARED" && row.bankAccount && (
              <p className="text-xs text-amber-800">
                Geri alınırsa “{row.bankAccount}” hesabındaki hareket de
                silinir.
              </p>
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
                  () =>
                    setChequeStateAction(row.id, {
                      status,
                      date,
                      endorsedTo,
                      bankAccountId: clearing && toBank ? accountId : "",
                    }),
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

function DeleteChequeButton({ chequeId }: { chequeId: string }) {
  const { run, error, pending } = useAction();
  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        className="text-destructive"
        aria-label="Sil"
        disabled={pending}
        onClick={() =>
          confirm("Çek / senet silinsin mi?") &&
          run(() => deleteChequeAction(chequeId))
        }
      >
        <Trash2Icon />
      </Button>
      <FormError message={error} />
    </>
  );
}

export type ChequeRow = {
  id: string;
  source: "OWN" | "SALE";
  direction: Direction;
  kind: "CHEQUE" | "NOTE";
  number: string | null;
  bank: string | null;
  branch: string | null;
  drawer: string | null;
  counterparty: string;
  amount: string;
  currency: string;
  amountTry: string | null;
  issueDate: string | null;
  dueDate: string;
  status: ChequeStatus;
  statusDate: string | null;
  endorsedTo: string | null;
  project: Option | null;
  note: string | null;
  bankAccount: string | null;
  nextStatuses: ChequeStatus[];
  open: boolean;
  /** Satış çeki: sözleşme bağlantısı ve bölüm */
  link: string | null;
  unit: string | null;
  form: ChequeForm | null;
};

const DUE_STYLE = {
  OVERDUE: "border-red-300 bg-red-50 text-red-700",
  TODAY: "border-amber-300 bg-amber-50 text-amber-800",
  SOON: "border-amber-300 bg-amber-50 text-amber-800",
  LATER: "",
} as const;

const STATUS_STYLE: Partial<Record<ChequeStatus, string>> = {
  CLEARED: "border-emerald-300 bg-emerald-50 text-emerald-800",
  BOUNCED: "border-red-300 bg-red-50 text-red-700",
  DEPOSITED: "border-sky-300 bg-sky-50 text-sky-800",
  ENDORSED: "border-violet-300 bg-violet-50 text-violet-800",
};

export function ChequeTable({
  rows,
  projects,
  accounts,
  today,
  canManage,
}: {
  rows: ChequeRow[];
  projects: Option[];
  accounts: Account[];
  today: string;
  canManage: boolean;
}) {
  const [direction, setDirection] = useState<"" | Direction>("");
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [q, setQ] = useState("");
  const todayDate = new Date(`${today}T00:00:00Z`);
  const shown = useMemo(() => {
    const s = q.trim().toLocaleLowerCase("tr");
    return rows.filter(
      (r) =>
        (!direction || r.direction === direction) &&
        (!onlyOpen || r.open) &&
        (!s ||
          [
            r.counterparty,
            r.drawer,
            r.number,
            r.bank,
            r.project?.name,
            r.endorsedTo,
          ].some((x) => x?.toLocaleLowerCase("tr").includes(s))),
    );
  }, [rows, direction, onlyOpen, q]);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label="Yön"
          value={direction}
          onChange={(e) => setDirection(e.target.value as "" | Direction)}
          className="max-w-[200px]"
        >
          <option value="">Alınan ve verilen</option>
          <option value="RECEIVED">Yalnız alınan</option>
          <option value="GIVEN">Yalnız verilen</option>
        </NativeSelect>
        <Input
          aria-label="Ara"
          placeholder="Kişi, firma, çek no…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs"
        />
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={onlyOpen}
            onCheckedChange={(v) => setOnlyOpen(v === true)}
          />
          Yalnız açık olanlar (tahsil / ödeme bekleyen)
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Vade</th>
              <th className="px-2 py-2 font-medium">Tür</th>
              <th className="px-2 py-2 font-medium">Kimden / kime</th>
              <th className="px-2 py-2 font-medium">Çek / senet</th>
              <th className="px-2 py-2 text-right font-medium">Tutar</th>
              <th className="px-2 py-2 font-medium">Durum</th>
              {canManage && <th className="px-4 py-2" />}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-6 text-center text-muted-foreground"
                >
                  Kayıt yok.
                </td>
              </tr>
            )}
            {shown.map((r) => {
              const due = dueState(new Date(r.dueDate), todayDate);
              const kind = r.kind === "CHEQUE" ? "çek" : "senet";
              return (
                <tr
                  key={`${r.source}-${r.id}`}
                  className={cn(
                    "border-b align-top last:border-0",
                    !r.open && "text-muted-foreground",
                  )}
                >
                  <td className="px-4 py-2 whitespace-nowrap">
                    <span className="font-medium text-foreground">
                      {formatDateOnly(r.dueDate)}
                    </span>
                    {r.open && due !== "LATER" && (
                      <Badge
                        variant="outline"
                        className={cn("ml-1", DUE_STYLE[due])}
                      >
                        {due === "OVERDUE"
                          ? "Vadesi geçti"
                          : due === "TODAY"
                            ? "Bugün"
                            : "Yaklaşıyor"}
                      </Badge>
                    )}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    <span
                      className={
                        r.direction === "RECEIVED"
                          ? "text-emerald-700"
                          : "text-foreground"
                      }
                    >
                      {r.direction === "RECEIVED"
                        ? `Alınan ${kind}`
                        : `Verilen ${kind}`}
                    </span>
                    {r.source === "SALE" && (
                      <span className="block text-xs text-muted-foreground">
                        Satış tahsilatı
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <span className="text-foreground">{r.counterparty}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[
                        r.drawer && r.drawer !== r.counterparty
                          ? `Keşideci: ${r.drawer}`
                          : null,
                        r.project?.name,
                        r.unit,
                        r.note,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-xs">
                    {[r.number ? `No ${r.number}` : null, r.bank, r.branch]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </td>
                  <td className="px-2 py-2 text-right font-medium tabular-nums text-foreground">
                    {formatMoney(r.amount, r.currency)}
                    {r.currency !== "TRY" && r.amountTry && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        ≈ {formatMoney(r.amountTry)}
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <Badge variant="outline" className={STATUS_STYLE[r.status]}>
                      {STATUS_LABELS[r.direction][r.status]}
                    </Badge>
                    <span className="block text-xs text-muted-foreground">
                      {[
                        r.statusDate && r.status !== "PORTFOLIO"
                          ? formatDateOnly(r.statusDate)
                          : null,
                        r.endorsedTo ? `→ ${r.endorsedTo}` : null,
                        r.bankAccount ? `Banka: ${r.bankAccount}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-2">
                      {r.source === "SALE" ? (
                        r.link && (
                          <Link
                            href={r.link}
                            className="text-xs text-primary hover:underline"
                          >
                            Tahsilatlarda yönet
                          </Link>
                        )
                      ) : (
                        <span className="flex justify-end gap-1">
                          <StatusDialog
                            row={r}
                            accounts={accounts}
                            today={today}
                          />
                          {r.form && (
                            <ChequeDialog
                              direction={r.direction}
                              projects={projects}
                              chequeId={r.id}
                              initial={r.form}
                            />
                          )}
                          <DeleteChequeButton chequeId={r.id} />
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
