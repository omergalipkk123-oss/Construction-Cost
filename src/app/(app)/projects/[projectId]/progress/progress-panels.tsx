"use client";

import { useState } from "react";
import { ListPlusIcon, PencilIcon, PlusIcon, Trash2Icon, TrendingUpIcon } from "lucide-react";
import { FormError, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAction } from "@/components/use-action";
import { cn } from "@/lib/utils";
import { addDefaultStagesAction, deleteProgressUpdateAction, deleteStageAction, saveStageAction, updateProgressAction } from "./actions";

export function AddDefaultStagesButton({ projectId }: { projectId: string }) {
  const { run, error, pending } = useAction();
  return (
    <span className="inline-flex flex-col gap-1">
      <Button disabled={pending} onClick={() => run(() => addDefaultStagesAction(projectId))}>
        <ListPlusIcon />
        Önerilen aşamaları ekle
      </Button>
      <FormError message={error} />
    </span>
  );
}

export type StageForm = { name: string; weight: string; plannedStart: string; plannedEnd: string; note: string; sortOrder: string };
const EMPTY_STAGE: StageForm = { name: "", weight: "", plannedStart: "", plannedEnd: "", note: "", sortOrder: "" };

/** Aşama ekleme / düzenleme: ad, ağırlık, planlanan başlangıç ve bitiş. */
export function StageDialog({ projectId, stageId, initial }: { projectId: string; stageId?: string; initial?: StageForm }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<StageForm>(initial ?? EMPTY_STAGE);
  const { run, error, fieldErrors, pending, reset } = useAction();
  const set = (patch: Partial<StageForm>) => setF((v) => ({ ...v, ...patch }));
  return (
    <>
      {stageId ? (
        <Button size="icon-sm" variant="ghost" aria-label="Aşamayı düzenle" onClick={() => (reset(), setF(initial ?? EMPTY_STAGE), setOpen(true))}>
          <PencilIcon />
        </Button>
      ) : (
        <Button size="sm" variant="outline" onClick={() => (reset(), setF(EMPTY_STAGE), setOpen(true))}>
          <PlusIcon />
          Aşama ekle
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{stageId ? "Aşamayı düzenle" : "Yeni aşama"}</DialogTitle>
            <DialogDescription>Ağırlık, aşamanın binanın tamamı içindeki payıdır (ör. kaba inşaat 30). Planlanan tarihler girilirse “plana göre” karşılaştırma yapılır.</DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="st-name" label="Aşama adı" required error={fieldErrors.name} className="sm:col-span-2">
              <Input id="st-name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="ör. Kaba inşaat (karkas)" />
            </FormField>
            <FormField id="st-weight" label="Ağırlık (%)" required error={fieldErrors.weight}>
              <Input id="st-weight" inputMode="decimal" value={f.weight} onChange={(e) => set({ weight: e.target.value })} placeholder="ör. 30" />
            </FormField>
            <FormField id="st-order" label="Sıra" error={fieldErrors.sortOrder} hint="Küçük sayı üstte">
              <Input id="st-order" inputMode="numeric" value={f.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} />
            </FormField>
            <FormField id="st-start" label="Planlanan başlangıç" error={fieldErrors.plannedStart}>
              <Input id="st-start" type="date" value={f.plannedStart} onChange={(e) => set({ plannedStart: e.target.value })} />
            </FormField>
            <FormField id="st-end" label="Planlanan bitiş" error={fieldErrors.plannedEnd}>
              <Input id="st-end" type="date" value={f.plannedEnd} onChange={(e) => set({ plannedEnd: e.target.value })} />
            </FormField>
            <FormField id="st-note" label="Not" className="sm:col-span-2">
              <Input id="st-note" value={f.note} onChange={(e) => set({ note: e.target.value })} />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button disabled={pending} onClick={() => run(() => saveStageAction(projectId, stageId ?? null, f), () => setOpen(false))}>
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteStageButton({ projectId, stageId, name }: { projectId: string; stageId: string; name: string }) {
  const { run, error, pending } = useAction();
  return (
    <>
      <Button size="icon-sm" variant="ghost" className="text-destructive" aria-label="Aşamayı sil" disabled={pending} onClick={() => confirm(`“${name}” aşaması ve geçmiş kayıtları silinsin mi?`) && run(() => deleteStageAction(projectId, stageId))}>
        <Trash2Icon />
      </Button>
      <FormError message={error} />
    </>
  );
}

const QUICK = [0, 25, 50, 75, 100];

/** Tüm aşamaların yüzdesini bir tarihte günceller (telefondan da kolay giriş). */
export function UpdateProgressDialog({ projectId, today, stages }: { projectId: string; today: string; stages: { id: string; name: string; percent: string }[] }) {
  const [open, setOpen] = useState(false);
  const initial = () => Object.fromEntries(stages.map((s) => [s.id, s.percent]));
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const { run, error, fieldErrors, pending, reset } = useAction();
  const changed = stages.filter((s) => (values[s.id] ?? "") !== s.percent).length;
  return (
    <>
      <Button
        onClick={() => {
          reset();
          setValues(initial());
          setDate(today);
          setNote("");
          setOpen(true);
        }}
      >
        <TrendingUpIcon />
        İlerlemeyi güncelle
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>İlerlemeyi güncelle</DialogTitle>
            <DialogDescription>Her aşamanın bugün ne kadarının bittiğini yüzde olarak girin. Yalnız değişen aşamalar geçmişe kaydedilir.</DialogDescription>
          </DialogHeader>
          <FormError message={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="pu-date" label="Tarih" required error={fieldErrors.date}>
              <Input id="pu-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </FormField>
            <FormField id="pu-note" label="Not" error={fieldErrors.note}>
              <Input id="pu-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="ör. 3. kat döşeme betonu döküldü" />
            </FormField>
          </div>
          <ul className="grid gap-2">
            {stages.map((s) => {
              const v = values[s.id] ?? "";
              return (
                <li key={s.id} className={cn("grid gap-2 rounded-lg border p-2.5 sm:grid-cols-[1fr_auto] sm:items-center", v !== s.percent && "border-primary/50 bg-primary/5")}>
                  <span className="text-sm font-medium">{s.name}</span>
                  <span className="flex flex-wrap items-center gap-1">
                    {QUICK.map((q) => (
                      <Button key={q} type="button" size="sm" variant={v === String(q) ? "default" : "outline"} className="h-8 px-2" onClick={() => setValues((x) => ({ ...x, [s.id]: String(q) }))}>
                        {q}
                      </Button>
                    ))}
                    <Input aria-label={`${s.name} yüzde`} inputMode="decimal" className="h-8 w-20 text-right" value={v} onChange={(e) => setValues((x) => ({ ...x, [s.id]: e.target.value }))} />
                    <span className="text-sm text-muted-foreground">%</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
            <Button
              disabled={pending || changed === 0}
              onClick={() =>
                run(
                  () => updateProgressAction(projectId, { date, note, items: stages.filter((s) => (values[s.id] ?? "") !== s.percent).map((s) => ({ stageId: s.id, percent: values[s.id] ?? "" })) }),
                  () => setOpen(false),
                )
              }
            >
              Kaydet{changed > 0 ? ` (${changed} aşama)` : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteUpdateButton({ projectId, updateId }: { projectId: string; updateId: string }) {
  const { run, error, pending } = useAction();
  return (
    <>
      <Button size="icon-sm" variant="ghost" className="text-destructive" aria-label="Kaydı sil" disabled={pending} onClick={() => confirm("Bu ilerleme kaydı silinsin mi? Aşamanın yüzdesi bir önceki kayda döner.") && run(() => deleteProgressUpdateAction(projectId, updateId))}>
        <Trash2Icon />
      </Button>
      <FormError message={error} />
    </>
  );
}
