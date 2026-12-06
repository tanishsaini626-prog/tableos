"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeCanvas } from "qrcode.react";
import {
  AlertTriangle,
  ChefHat,
  DoorOpen,
  Download,
  Move,
  Plus,
  Printer,
  QrCode,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { getAppUrl } from "@/lib/env";
import { canAddTable } from "@/lib/plans";
import { useTenantSnapshot } from "@/lib/store/use-tenant-snapshot";
import type { FloorTable, TableShape } from "@/lib/types";

const SHAPES: TableShape[] = ["square", "round", "rect"];

export default function AdminFloorPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { snapshot, loading, client, refresh } = useTenantSnapshot(slug);
  const { toast } = useToast();

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPositions, setDragPositions] = useState<Record<string, { x: number; y: number }>>(
    {}
  );
  const [limitError, setLimitError] = useState<string | null>(null);
  const [qrModalTables, setQrModalTables] = useState<FloorTable[] | null>(null);
  const [origin, setOrigin] = useState(() => getAppUrl());

  useEffect(() => {
    setOrigin(getAppUrl(window.location.origin));
  }, []);

  if (loading || !snapshot) {
    return (
      <div className="rounded-2xl border border-surface-border bg-surface-card p-12 text-center text-sm text-ink-secondary">
        Loading Floor Designer...
      </div>
    );
  }

  const { restaurant, tables } = snapshot;
  const sortedTables = [...tables].sort((a, b) => a.table_number - b.table_number);
  const selectedTable = sortedTables.find((t) => t.id === selectedTableId) ?? sortedTables[0] ?? null;
  const limitCheck = canAddTable(restaurant, sortedTables.length);

  const handleAddTable = async () => {
    setLimitError(null);
    if (!limitCheck.allowed) {
      setLimitError(limitCheck.reason ?? "Table limit reached for your plan.");
      return;
    }

    const nextNumber =
      sortedTables.length > 0
        ? Math.max(...sortedTables.map((t) => t.table_number)) + 1
        : 1;
    const col = (nextNumber - 1) % 4;
    const row = Math.floor((nextNumber - 1) / 4);

    const created = await client.createFloorTable({
      restaurant_id: restaurant.id,
      table_number: nextNumber,
      label: `T${nextNumber}`,
      capacity: 4,
      shape: "square",
      pos_x: 60 + col * 165,
      pos_y: 80 + row * 130,
    });
    setSelectedTableId(created.id);
    await refresh();
    toast(`Table T${created.table_number} added to floor`);
  };

  const handleUpdateSelected = async (
    patch: Partial<Pick<FloorTable, "label" | "capacity" | "shape">>
  ) => {
    if (!selectedTable) return;
    await client.updateFloorTable(restaurant.id, selectedTable.id, patch);
    await refresh();
  };

  const handleDeleteSelected = async () => {
    if (!selectedTable) return;
    const removedLabel = selectedTable.label;
    await client.deleteFloorTable(restaurant.id, selectedTable.id);
    setSelectedTableId(null);
    await refresh();
    toast(`Removed ${removedLabel}`, "info");
  };

  // Drag handlers on the 2D floor grid
  const handlePointerDown = (table: FloorTable, e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedTableId(table.id);
    setDraggingId(table.id);
    setDragPositions((prev) => ({
      ...prev,
      [table.id]: { x: table.pos_x, y: table.pos_y },
    }));
  };

  const handlePointerMove = (table: FloorTable, e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingId !== table.id || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(16, Math.min(rect.width - 116, e.clientX - rect.left - 50));
    const y = Math.max(52, Math.min(rect.height - 104, e.clientY - rect.top - 36));
    setDragPositions((prev) => ({ ...prev, [table.id]: { x: Math.round(x), y: Math.round(y) } }));
  };

  const handlePointerUp = async (table: FloorTable) => {
    if (draggingId !== table.id) return;
    setDraggingId(null);
    const finalPos = dragPositions[table.id];
    if (finalPos) {
      await client.updateFloorTable(restaurant.id, table.id, {
        pos_x: finalPos.x,
        pos_y: finalPos.y,
      });
      await refresh();
      toast(`Saved T${table.table_number} position`);
    }
  };

  const getTableUrl = (tableNumber: number) =>
    `${origin}/${restaurant.slug}/table/T${tableNumber}`;

  const handleDownloadPng = (tableNumber: number) => {
    const canvas = document.getElementById(
      `qr-canvas-T${tableNumber}`
    ) as HTMLCanvasElement | null;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${restaurant.slug}-table-T${tableNumber}-qr.png`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-accent">
            Floor &amp; QR Codes
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
            Interactive Floor Designer
          </h1>
          <p className="mt-1 text-xs text-ink-secondary">
            Drag tables to match your dining room layout and print scannable QR cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQrModalTables(sortedTables)}
            className="inline-flex items-center gap-2 rounded-xl border border-surface-border bg-surface-card px-4 py-2.5 text-xs font-bold hover:border-brand-accent"
          >
            <QrCode className="h-4 w-4 text-brand-accent" />
            Print All QR Cards
          </button>
          <button
            type="button"
            onClick={() => void handleAddTable()}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-accent px-4 py-2.5 text-xs font-bold text-white shadow-glow-orange transition hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            Add Table ({sortedTables.length}/{limitCheck.limit ?? "∞"})
          </button>
        </div>
      </div>

      {/* Plan Limit Upgrade Banner */}
      {limitError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-accent/40 bg-brand-accent-soft p-4 text-xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-brand-accent" />
            <span className="font-semibold text-ink-primary">{limitError}</span>
          </div>
          <Link
            href={`/${slug}/admin/billing`}
            className="rounded-xl bg-brand-accent px-3.5 py-1.5 text-xs font-bold text-white"
          >
            Upgrade Plan →
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 2D Floor Canvas */}
        <div className="lg:col-span-8">
          <div
            ref={canvasRef}
            className="relative h-[520px] w-full overflow-hidden rounded-3xl border border-surface-border bg-surface-card shadow-card-light"
            style={{
              backgroundImage:
                "radial-gradient(var(--surface-border) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          >
            {/* Fixed Zone: Kitchen (Top) */}
            <div className="pointer-events-none absolute inset-x-6 top-3 flex items-center justify-center gap-2 rounded-xl border border-surface-border bg-surface-muted/90 py-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
              <ChefHat className="h-3.5 w-3.5 text-brand-accent" />
              Kitchen Pass &amp; Expedite
            </div>

            {/* Draggable Table Nodes */}
            {sortedTables.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                <p className="text-sm font-bold">No floor tables yet</p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Add your first table to start designing your floor and generating QR codes.
                </p>
                <button
                  type="button"
                  onClick={() => void handleAddTable()}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-accent px-4 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add First Table
                </button>
              </div>
            )}
            {sortedTables.map((table) => {
              const pos = dragPositions[table.id] ?? { x: table.pos_x, y: table.pos_y };
              const isSelected = selectedTable?.id === table.id;
              const shapeClass =
                table.shape === "round"
                  ? "h-20 w-20 rounded-full"
                  : table.shape === "rect"
                    ? "h-16 w-28 rounded-2xl"
                    : "h-20 w-20 rounded-2xl";

              return (
                <div
                  key={table.id}
                  onPointerDown={(e) => handlePointerDown(table, e)}
                  onPointerMove={(e) => handlePointerMove(table, e)}
                  onPointerUp={() => void handlePointerUp(table)}
                  style={{ left: pos.x, top: pos.y }}
                  className={`absolute flex cursor-grab flex-col items-center justify-center border-2 bg-surface-card shadow-sm select-none active:cursor-grabbing ${shapeClass} ${
                    isSelected
                      ? "z-10 border-brand-accent ring-4 ring-brand-accent/20"
                      : "border-surface-border hover:border-ink-muted"
                  }`}
                >
                  <span className="tabular-mono text-xs font-extrabold">
                    T{table.table_number}
                  </span>
                  <span className="text-[10px] text-ink-secondary">
                    {table.capacity} seats
                  </span>
                  <Move className="mt-0.5 h-3 w-3 text-ink-muted" />
                </div>
              );
            })}

            {/* Fixed Zone: Entrance (Bottom) */}
            <div className="pointer-events-none absolute inset-x-20 bottom-3 flex items-center justify-center gap-2 rounded-xl border border-dashed border-surface-border bg-surface-canvas/90 py-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              <DoorOpen className="h-3.5 w-3.5" />
              Main Guest Entrance
            </div>
          </div>
        </div>

        {/* Selected Table Inspector */}
        <div className="space-y-4 rounded-3xl border border-surface-border bg-surface-card p-5 shadow-card-light lg:col-span-4">
          {selectedTable ? (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Selected Table
                  </p>
                  <h2 className="text-lg font-extrabold">{selectedTable.label}</h2>
                </div>
                <span className="tabular-mono rounded-lg bg-brand-accent-soft px-2.5 py-1 text-xs font-bold text-brand-accent">
                  T{selectedTable.table_number}
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Table Label
                  </label>
                  <input
                    type="text"
                    value={selectedTable.label}
                    onChange={(e) =>
                      void handleUpdateSelected({ label: e.target.value })
                    }
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 text-sm outline-none focus:border-brand-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Seat Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={selectedTable.capacity}
                    onChange={(e) =>
                      void handleUpdateSelected({
                        capacity: Math.max(1, Number(e.target.value) || 2),
                      })
                    }
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2 tabular-mono text-sm outline-none focus:border-brand-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Table Shape
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {SHAPES.map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() => void handleUpdateSelected({ shape })}
                        className={`rounded-xl border py-2 text-xs font-semibold capitalize transition ${
                          selectedTable.shape === shape
                            ? "border-brand-accent bg-brand-accent-soft text-brand-accent"
                            : "border-surface-border bg-surface-canvas text-ink-secondary"
                        }`}
                      >
                        {shape}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-surface-canvas p-3 text-xs text-ink-secondary">
                  <p className="tabular-mono">
                    Coordinates: X {Math.round(selectedTable.pos_x)} · Y{" "}
                    {Math.round(selectedTable.pos_y)}
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQrModalTables([selectedTable])}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-accent py-2.5 text-xs font-bold text-white"
                >
                  <QrCode className="h-4 w-4" />
                  View &amp; Print Table QR Card
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteSelected()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-surface-border py-2.5 text-xs font-semibold text-status-alert hover:bg-status-alert/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Table
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-ink-secondary">
              Select a table on the floor plan or click &ldquo;Add Table&rdquo;.
            </p>
          )}
        </div>
      </div>

      {/* Printable QR Code Cards Modal */}
      {qrModalTables && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="qr-print-sheet max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-surface-border bg-surface-card p-6 shadow-2xl">
            <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-4">
              <div>
                <h2 className="text-lg font-extrabold">Printable Table QR Cards</h2>
                <p className="text-xs text-ink-secondary">
                  Print directly or save as PDF for table tents and acrylic stands.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-accent px-4 py-2 text-xs font-bold text-white"
                >
                  <Printer className="h-4 w-4" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setQrModalTables(null)}
                  className="rounded-xl border border-surface-border p-2 text-ink-secondary hover:text-ink-primary"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3">
              {qrModalTables.map((table) => {
                const tableUrl = getTableUrl(table.table_number);
                return (
                  <div
                    key={table.id}
                    className="flex flex-col items-center rounded-2xl border-2 border-surface-border bg-white p-5 text-center text-[#141413]"
                  >
                    <span
                      className="rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white"
                      style={{ backgroundColor: restaurant.brand_color }}
                    >
                      {restaurant.name}
                    </span>
                    <h3 className="mt-2 text-lg font-extrabold">{table.label}</h3>
                    <p className="mb-3 text-[11px] text-[#575651]">
                      Scan to order, call waiter &amp; split bill
                    </p>

                    <div className="rounded-2xl border border-[#E5E5E0] bg-white p-3">
                      <QRCodeCanvas
                        id={`qr-canvas-T${table.table_number}`}
                        value={tableUrl}
                        size={156}
                        bgColor="#FFFFFF"
                        fgColor="#141413"
                        level="M"
                      />
                    </div>

                    <p className="mt-3 max-w-full truncate tabular-mono text-[10px] text-[#8C8A82]">
                      /{restaurant.slug}/table/T{table.table_number}
                    </p>

                    <button
                      type="button"
                      onClick={() => handleDownloadPng(table.table_number)}
                      className="no-print mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E0] px-3 py-1.5 text-[11px] font-semibold text-[#141413] hover:bg-[#F8F7F4]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PNG
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
