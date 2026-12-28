"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownLeftIcon, ArrowLeftRightIcon, ArrowUpRightIcon, PencilIcon, PlusIcon, ScaleIcon, Trash2Icon } from "lucide-react";
import { FormError, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useAction } from "@/components/use-action";
import { CURRENCY_LABELS } from "@/lib/expenses/labels";
import { formatMoney } from "@/lib/format";
import {
  addBankTransactionAction,
  addBankTransferAction,
  deleteBankAccountAction,
  deleteBankTransactionAction,
  reconcileBankAccountAction,
  saveBankAccountAction,
} from "./actions";

export type AccountForm = {
  name: string;
  bank: string;
  branch: string;
  iban: string;
  currency: string;
  openingBalance: string;
  openingDate: string;
  notes: string;
  sortOrder: string;
  active: boolean;
};

/** Hesap aç / düzenle. */
export function AccountDialog({ accountId, initial, today }: { accountId?: string; initial?: AccountForm; today: string }) {
  const empty: AccountForm = { name: "", bank: "", branch: "", iban: "", currency: "TRY", openingBalance: "0", openingDate: today, notes: "", sortOrder: "", active: true };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<AccountForm>(initial ?? empty);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const router = useRouter();
  const set = (patch: Partial<AccountForm>) => setF((v) => ({ ...v, ...patch }));
  return (
    <>
      {accountId ? (
        <Button variant="outline" onClick={() => (reset(), setF(initial ?? empty), setOpen(true))}>
          <PencilIcon />
          Hesabı düzenle
        </Button>
      ) : (
        <Button onClick={() => (reset(), setF(empty), setOpen(true))}>
          <PlusIcon />
          Hesap ekle
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{accountId ? "Hesabı düzenle" : "Yeni banka hesabı"}</DialogTitle>
            <DialogDescription>
              Açılış bakiyesi, takibe başladığınız gün hesapta olan paradır (bankadaki bakiye). Sonraki giriş ve çıkışlar bunun üstüne eklenir. Kasa için de bir “hesap” açabilirsiniz.
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="ba-name" label="Hesap adı" required error={fieldErrors.name} className="sm:col-span-2">
              <Input id="ba-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="ör. Ziraat TL ticari" />
            </FormField>
            <FormField id="ba-bank" label="Banka" error={fieldErrors.bank}>
              <Input id="ba-bank" value={f.bank} onChange={(e) => set({ bank: e.target.value })} placeholder="ör. Ziraat Bankası" />
            </FormField>
            <FormField id="ba-branch" label="Şube" error={fieldErrors.branch}>
              <Input id="ba-branch" value={f.branch} onChange={(e) => set({ branch: e.target.value })} />
            </FormField>
            <FormField id="ba-iban" label="IBAN" error={fieldErrors.iban} className="sm:col-span-2">
              <Input id="ba-iban" value={f.iban} onChange={(e) => set({ iban: e.target.value })} placeholder="TR.." />
            </FormField>
            <FormField id="ba-cur" label="Para birimi" required error={fieldErrors.currency}>
              <NativeSelect id="ba-cur" value={f.currency} onChange={(e) => set({ currency: e.target.value })}>
                {Object.entries(CURRENCY_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="ba-open" label="Açılış bakiyesi" required error={fieldErrors.openingBalance} hint="Eksi bakiye için başına - yazın">
              <Input id="ba-open" inputMode="decimal" value={f.openingBalance} onChange={(e) => set({ openingBalance: e.target.value })} />
            </FormField>
            <FormField id="ba-date" label="Açılış tarihi" required error={fieldErrors.openingDate}>
              <Input id="ba-date" type="date" value={f.openingDate} onChange={(e) => set({ openingDate: e.target.value })} />
            </FormField>
            <FormField id="ba-order" label="Sıra" error={fieldErrors.sortOrder} hint="Küçük sayı üstte">
              <Input id="ba-order" inputMode="numeric" value={f.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} />
            </FormField>
            <FormField id="ba-notes" label="Not" className="sm:col-span-2">
              <Input id="ba-notes" value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
            </FormField>
            {accountId && (
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Checkbox checked={f.active} onCheckedChange={(v) => set({ active: v === true })} />
                Hesap kullanımda (pasif hesaplar toplama katılmaz)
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
                  () => saveBankAccountAction(accountId ?? null, f),
                  (r) => {
                    setOpen(false);
                    if (!accountId) router.push(`/company/bank-accounts/${r.id}`);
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

export function DeleteAccountButton({ accountId }: { accountId: string }) {
  const { run, error, pending } = useAction();
  const router = useRouter();
  return (
    <span className="inline-flex flex-col gap-1">
      <Button variant="outline" className="text-destructive" disabled={pending} onClick={() => confirm("Hesap silinsin mi?") && run(() => deleteBankAccountAction(accountId), () => router.push("/company/bank-accounts"))}>
        <Trash2Icon />
        Hesabı sil
      </Button>
      <FormError message={error} />
    </span>
  );
}

type Option = { id: string; name: string };

/** Para girişi veya çıkışı. */
export function MovementDialog({ accountId, direction, today, currency, projects }: { accountId: string; direction: "IN" | "OUT"; today: string; currency: string; projects: Option[] }) {
  const empty = { date: today, amount: "", description: "", counterparty: "", projectId: "" };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<typeof empty>) => setF((v) => ({ ...v, ...patch }));
  const isIn = direction === "IN";
  return (
    <>
      <Button variant={isIn ? "default" : "outline"} onClick={() => (reset(), setF(empty), setOpen(true))}>
        {isIn ? <ArrowDownLeftIcon /> : <ArrowUpRightIcon />}
        {isIn ? "Para girişi" : "Para çıkışı"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isIn ? "Para girişi" : "Para çıkışı"}</DialogTitle>
            <DialogDescription>{isIn ? "Hesaba yatan para: tahsilat, kredi, ortak sermayesi …" : "Hesaptan çıkan para: ödeme, çek, kredi taksiti, masraf …"} Tutar hesabın para biriminde ({CURRENCY_LABELS[currency as keyof typeof CURRENCY_LABELS] ?? currency}).</DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="bt-date" label="Tarih" required error={fieldErrors.date}>
              <Input id="bt-date" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
            </FormField>
            <FormField id="bt-amount" label="Tutar" required error={fieldErrors.amount}>
              <Input id="bt-amount" inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
            </FormField>
            <FormField id="bt-party" label={isIn ? "Kimden" : "Kime"} error={fieldErrors.counterparty}>
              <Input id="bt-party" value={f.counterparty} onChange={(e) => set({ counterparty: e.target.value })} />
            </FormField>
            <FormField id="bt-project" label="İlgili proje" error={fieldErrors.projectId}>
              <NativeSelect id="bt-project" value={f.projectId} onChange={(e) => set({ projectId: e.target.value })}>
                <option value="">— Yok / şirket geneli —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="bt-desc" label="Açıklama" error={fieldErrors.description} className="sm:col-span-2">
              <Input id="bt-desc" value={f.description} onChange={(e) => set({ description: e.target.value })} placeholder={isIn ? "ör. No 12 daire taksiti" : "ör. Beton faturası ödemesi"} />
            </FormField>
          </div>
          <p className="text-xs text-muted-foreground">Bu kayıt yalnız banka bakiyesini değiştirir; proje harcaması veya tahsilatı olarak ayrıca girilmesi gerekenler kendi ekranından girilir.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button disabled={pending} onClick={() => run(() => addBankTransactionAction(accountId, { ...f, direction }), () => setOpen(false))}>
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Hesaplar arası virman. */
export function TransferDialog({ accounts, fromId, today, variant = "outline" }: { accounts: (Option & { currency: string })[]; fromId?: string; today: string; variant?: "outline" | "default" }) {
  const empty = { fromId: fromId ?? accounts[0]?.id ?? "", toId: accounts.find((a) => a.id !== (fromId ?? accounts[0]?.id))?.id ?? "", date: today, amountOut: "", amountIn: "", description: "" };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<typeof empty>) => setF((v) => ({ ...v, ...patch }));
  const from = accounts.find((a) => a.id === f.fromId);
  const to = accounts.find((a) => a.id === f.toId);
  const fx = from && to && from.currency !== to.currency;
  if (accounts.length < 2) return null;
  return (
    <>
      <Button variant={variant} onClick={() => (reset(), setF(empty), setOpen(true))}>
        <ArrowLeftRightIcon />
        Virman
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Hesaplar arası virman</DialogTitle>
            <DialogDescription>Şirketin bir hesabından diğerine para aktarma. Bir hesaptan çıkar, diğerine girer.</DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="tr-from" label="Çıkan hesap" required error={fieldErrors.fromId}>
              <NativeSelect id="tr-from" value={f.fromId} onChange={(e) => set({ fromId: e.target.value })}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({CURRENCY_LABELS[a.currency as keyof typeof CURRENCY_LABELS] ?? a.currency})
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="tr-to" label="Giren hesap" required error={fieldErrors.toId}>
              <NativeSelect id="tr-to" value={f.toId} onChange={(e) => set({ toId: e.target.value })}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({CURRENCY_LABELS[a.currency as keyof typeof CURRENCY_LABELS] ?? a.currency})
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="tr-date" label="Tarih" required error={fieldErrors.date}>
              <Input id="tr-date" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
            </FormField>
            <FormField id="tr-out" label={fx ? `Çıkan tutar (${from?.currency})` : "Tutar"} required error={fieldErrors.amountOut}>
              <Input id="tr-out" inputMode="decimal" value={f.amountOut} onChange={(e) => set({ amountOut: e.target.value })} />
            </FormField>
            {fx && (
              <FormField id="tr-in" label={`Giren tutar (${to?.currency})`} required error={fieldErrors.amountIn} hint="Para birimleri farklı: bankanın çevirdiği tutar">
                <Input id="tr-in" inputMode="decimal" value={f.amountIn} onChange={(e) => set({ amountIn: e.target.value })} />
              </FormField>
            )}
            <FormField id="tr-desc" label="Açıklama" className="sm:col-span-2">
              <Input id="tr-desc" value={f.description} onChange={(e) => set({ description: e.target.value })} />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button disabled={pending} onClick={() => run(() => addBankTransferAction({ ...f, amountIn: fx ? f.amountIn : "" }), () => setOpen(false))}>
              Aktar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Bankadaki gerçek bakiyeyi yazıp farkı düzeltme hareketi olarak kaydetme. */
export function ReconcileDialog({ accountId, today, balance, currency }: { accountId: string; today: string; balance: string; currency: string }) {
  const empty = { date: today, actual: "", note: "" };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const [done, setDone] = useState<string | null>(null);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<typeof empty>) => setF((v) => ({ ...v, ...patch }));
  return (
    <>
      <Button variant="outline" onClick={() => (reset(), setF(empty), setDone(null), setOpen(true))}>
        <ScaleIcon />
        Bakiyeyi eşitle
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bakiyeyi bankayla eşitle</DialogTitle>
            <DialogDescription>
              Bankanın (internet şubesinin) gösterdiği bakiyeyi yazın. Programdaki bakiye ({formatMoney(balance, currency)}) ile aradaki fark tek bir “bakiye eşitleme” hareketi olarak kaydedilir.
            </DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          {done ? (
            <p className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Fark kaydedildi: {formatMoney(done, currency)}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="rc-date" label="Tarih" required error={fieldErrors.date}>
                <Input id="rc-date" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
              </FormField>
              <FormField id="rc-actual" label="Bankadaki bakiye" required error={fieldErrors.actual}>
                <Input id="rc-actual" inputMode="decimal" value={f.actual} onChange={(e) => set({ actual: e.target.value })} />
              </FormField>
              <FormField id="rc-note" label="Not" className="sm:col-span-2">
                <Input id="rc-note" value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder="ör. Aralık sonu ekstresi" />
              </FormField>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {done ? "Kapat" : "Vazgeç"}
            </Button>
            {!done && (
              <Button disabled={pending} onClick={() => run(() => reconcileBankAccountAction(accountId, f), (r) => setDone(r.diff))}>
                Eşitle
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteTransactionButton({ transactionId, transfer }: { transactionId: string; transfer: boolean }) {
  const { run, error, pending } = useAction();
  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        className="text-destructive"
        aria-label="Hareketi sil"
        disabled={pending}
        onClick={() => confirm(transfer ? "Virman iki hesaptan birlikte silinsin mi?" : "Hareket silinsin mi?") && run(() => deleteBankTransactionAction(transactionId))}
      >
        <Trash2Icon />
      </Button>
      <FormError message={error} />
    </>
  );
}
