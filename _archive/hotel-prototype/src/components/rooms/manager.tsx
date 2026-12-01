"use client";

import * as React from "react";
import { Pencil, Plus, Wrench, X, CheckCircle2, Sparkles, Brush } from "lucide-react";
import type { HousekeepingStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/form";
import { RoomState } from "@/components/status";
import { useAction } from "@/components/use-action";
import { endMaintenanceAction, maintenanceAction, roomStatusAction, saveRoomAction, saveRoomTypeAction } from "@/app/actions";
import { addDays, fmtDate, type ISODate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

type RType = { id: string; code: string; name: string; description: string; capacity: number; baseRate: number; amenities: string[]; rooms: number };
type Room = { id: string; number: string; floor: number; typeId: string; typeName: string; hk: HousekeepingStatus; active: boolean; notes: string; occupancy: string; outOfOrder: boolean; assignable: boolean };
type Block = { id: string; roomId: string; start: ISODate; end: ISODate; reason: string; room: string };

export function RoomsManager({ today, canManage, canBlock, types, rooms, blocks }: { today: ISODate; canManage: boolean; canBlock: boolean; types: RType[]; rooms: Room[]; blocks: Block[] }) {
  const [editRoom, setEditRoom] = React.useState<Room | "new" | null>(null);
  const [editType, setEditType] = React.useState<RType | "new" | null>(null);
  const [blockFor, setBlockFor] = React.useState<Room | null>(null);
  const { exec, pending } = useAction();
  const [busy, setBusy] = React.useState<string | null>(null);
  const counts = {
    assignable: rooms.filter((r) => r.assignable).length,
    occupied: rooms.filter((r) => r.occupancy !== "Vacant").length,
    dirty: rooms.filter((r) => r.hk === "DIRTY" || r.hk === "IN_PROGRESS").length,
    ooo: rooms.filter((r) => r.outOfOrder).length,
  };

  return (
    <div className="flex flex-col gap-6 px-4 py-4 md:px-6">
      <p className="tnum flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-700">
        <span><CheckCircle2 className="mr-1 inline size-4 text-clean" aria-hidden />{counts.assignable} ready to assign</span>
        <span>{counts.occupied} occupied</span>
        <span><Brush className="mr-1 inline size-4 text-dirty" aria-hidden />{counts.dirty} need cleaning</span>
        <span><Wrench className="mr-1 inline size-4 text-maint" aria-hidden />{counts.ooo} out of order</span>
      </p>

      <section aria-labelledby="rooms-h">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="rooms-h" className="font-serif text-xl">Rooms</h2>
          {canManage && <Button size="sm" onClick={() => setEditRoom("new")}><Plus /> Add room</Button>}
        </div>
        <div className="overflow-x-auto rounded-lg border border-line bg-ivory-50">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.06em] text-ink-500">
                <th className="px-4 py-2 font-medium">Room</th>
                <th className="py-2 font-medium">Type</th>
                <th className="py-2 font-medium">Occupancy</th>
                <th className="py-2 font-medium">Housekeeping</th>
                <th className="py-2 font-medium">Maintenance</th>
                <th className="py-2 font-medium">Assignable now</th>
                <th className="px-4 py-2 text-right font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rooms.map((r) => (
                <tr key={r.id} className={cn("border-b border-line last:border-0", !r.active && "opacity-50")}>
                  <td className="tnum px-4 py-2 text-base font-semibold">{r.number}<span className="ml-2 text-xs font-normal text-ink-500">Fl {r.floor}</span></td>
                  <td className="py-2">{r.typeName}</td>
                  <td className="py-2">{r.occupancy}</td>
                  <td className="py-2">
                    <div className="flex items-center gap-1.5">
                      <RoomState status={r.hk} />
                      <Select
                        aria-label={`Set housekeeping status for room ${r.number}`}
                        className="h-7 w-[104px] text-xs"
                        value=""
                        disabled={pending && busy === r.id}
                        onChange={(e) => {
                          const v = e.target.value as "CLEAN" | "DIRTY" | "INSPECTED";
                          if (!v) return;
                          setBusy(r.id);
                          exec(() => roomStatusAction(r.id, v));
                        }}
                      >
                        <option value="">Set…</option>
                        <option value="CLEAN">Clean</option>
                        <option value="INSPECTED">Inspected</option>
                        <option value="DIRTY">Dirty</option>
                      </Select>
                    </div>
                  </td>
                  <td className="py-2">{r.outOfOrder ? <RoomState status="MAINTENANCE" /> : <span className="text-ink-500">OK</span>}</td>
                  <td className="py-2">{r.assignable ? <span className="inline-flex items-center gap-1 text-clean"><Sparkles className="size-4" aria-hidden />Yes</span> : <span className="text-ink-500">No</span>}</td>
                  <td className="px-4 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      {canBlock && <Button size="sm" variant="ghost" onClick={() => setBlockFor(r)}><Wrench /> Block</Button>}
                      {canManage && <Button size="sm" variant="ghost" onClick={() => setEditRoom(r)} aria-label={`Edit room ${r.number}`}><Pencil /></Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="mb-h">
        <h2 id="mb-h" className="mb-2 font-serif text-xl">Maintenance blocks</h2>
        {blocks.length === 0 ? <p className="text-sm text-ink-500">No current or upcoming blocks.</p> : (
          <ul className="flex flex-col gap-2">
            {blocks.map((b) => (
              <li key={b.id} className="hatch flex items-center gap-3 rounded-md border border-maint/30 px-3 py-2">
                <Wrench className="size-4 text-maint" aria-hidden />
                <span className="tnum font-semibold">{b.room}</span>
                <span className="flex-1 bg-maint-bg/80 px-1 text-sm">{b.reason} · <span className="tnum">{fmtDate(b.start)} → {fmtDate(b.end)}</span>{b.start <= today ? " · active now" : ""}</span>
                {canBlock && <Button size="sm" onClick={() => { setBusy(b.id); exec(() => endMaintenanceAction(b.id)); }} loading={pending && busy === b.id}><X /> Clear</Button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="rt-h">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="rt-h" className="font-serif text-xl">Room types & rates</h2>
          {canManage && <Button size="sm" onClick={() => setEditType("new")}><Plus /> Add type</Button>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {types.map((t) => (
            <article key={t.id} className="rounded-lg border border-line bg-ivory-50 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-brass-700">{t.code}</div>
                  <h3 className="font-serif text-lg">{t.name}</h3>
                </div>
                {canManage && <Button size="icon" variant="ghost" onClick={() => setEditType(t)} aria-label={`Edit ${t.name}`}><Pencil /></Button>}
              </div>
              <p className="tnum mt-1 text-xl font-semibold">{formatMoney(t.baseRate)}<span className="text-sm font-normal text-ink-500"> / night</span></p>
              <p className="text-sm text-ink-500">Sleeps {t.capacity} · {t.rooms} room{t.rooms === 1 ? "" : "s"}</p>
              {t.description && <p className="mt-2 text-sm text-ink-700">{t.description}</p>}
              <ul className="mt-2 flex flex-wrap gap-1">{t.amenities.map((a) => <li key={a} className="rounded-full border border-line px-2 py-0.5 text-xs text-ink-700">{a}</li>)}</ul>
            </article>
          ))}
        </div>
      </section>

      {editRoom && <RoomDialog room={editRoom === "new" ? null : editRoom} types={types} onClose={() => setEditRoom(null)} />}
      {editType && <TypeDialog t={editType === "new" ? null : editType} onClose={() => setEditType(null)} />}
      {blockFor && <BlockDialog room={blockFor} today={today} onClose={() => setBlockFor(null)} />}
    </div>
  );
}

function RoomDialog({ room, types, onClose }: { room: Room | null; types: RType[]; onClose: () => void }) {
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState({ number: room?.number ?? "", floor: room?.floor ?? 1, roomTypeId: room?.typeId ?? types[0]?.id ?? "", notes: room?.notes ?? "", active: room?.active ?? true });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={room ? `Edit room ${room.number}` : "Add room"}>
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => saveRoomAction(room?.id ?? null, f), { onSuccess: onClose }); }}>
          <Field label="Room number" htmlFor="rm-n"><Input id="rm-n" required value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} /></Field>
          <Field label="Floor" htmlFor="rm-f"><Input id="rm-f" type="number" min={0} value={f.floor} onChange={(e) => setF({ ...f, floor: Number(e.target.value) })} /></Field>
          <Field label="Type" htmlFor="rm-t" className="col-span-2"><Select id="rm-t" value={f.roomTypeId} onChange={(e) => setF({ ...f, roomTypeId: e.target.value })}>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
          <Field label="Notes" htmlFor="rm-no" className="col-span-2"><Textarea id="rm-no" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--color-brass-500)]" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active (sellable)</label>
          <div className="col-span-2"><FormError message={error} /></div>
          <div className="col-span-2 flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={pending}>Save room</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TypeDialog({ t, onClose }: { t: RType | null; onClose: () => void }) {
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState({ code: t?.code ?? "", name: t?.name ?? "", description: t?.description ?? "", capacity: t?.capacity ?? 2, baseRate: t ? (t.baseRate / 100).toString() : "", amenities: t?.amenities.join(", ") ?? "" });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={t ? `Edit ${t.name}` : "Add room type"}>
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => saveRoomTypeAction(t?.id ?? null, f), { onSuccess: onClose }); }}>
          <Field label="Code" htmlFor="rt-c"><Input id="rt-c" required maxLength={8} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
          <Field label="Capacity" htmlFor="rt-cap"><Input id="rt-cap" type="number" min={1} max={10} value={f.capacity} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} /></Field>
          <Field label="Name" htmlFor="rt-n" className="col-span-2"><Input id="rt-n" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Base rate (₹ / night)" htmlFor="rt-r" className="col-span-2"><Input id="rt-r" inputMode="decimal" required value={f.baseRate} onChange={(e) => setF({ ...f, baseRate: e.target.value })} /></Field>
          <Field label="Amenities (comma separated)" htmlFor="rt-a" className="col-span-2"><Input id="rt-a" value={f.amenities} onChange={(e) => setF({ ...f, amenities: e.target.value })} /></Field>
          <Field label="Description" htmlFor="rt-d" className="col-span-2"><Textarea id="rt-d" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <div className="col-span-2"><FormError message={error} /></div>
          <div className="col-span-2 flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={pending}>Save type</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BlockDialog({ room, today, onClose }: { room: Room; today: ISODate; onClose: () => void }) {
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState({ startDate: today, endDate: addDays(today, 2), reason: "" });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Block room ${room.number}`} description="An out-of-order room can't be booked or assigned for these nights. Existing stays must be moved first.">
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => maintenanceAction({ roomId: room.id, ...f }), { onSuccess: onClose }); }}>
          <Field label="From" htmlFor="bl-s"><Input id="bl-s" type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
          <Field label="Until (exclusive)" htmlFor="bl-e"><Input id="bl-e" type="date" min={addDays(f.startDate, 1)} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
          <Field label="Reason" htmlFor="bl-r" className="col-span-2"><Input id="bl-r" required value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Plumbing leak" /></Field>
          <div className="col-span-2"><FormError message={error} /></div>
          <div className="col-span-2 flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={pending}>Block room</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
