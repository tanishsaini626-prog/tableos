"use client";

import { useEffect } from "react";
import { Printer, X } from "lucide-react";
import { formatMoney } from "@/lib/store";
import type { FloorTable, MenuItem, Order, OrderItem, Restaurant } from "@/lib/types";

interface PrintTicketProps {
  open: boolean;
  mode: "kot" | "bill";
  restaurant: Restaurant;
  table: FloorTable | null;
  order: Order;
  items: OrderItem[];
  menuItems: MenuItem[];
  stationName?: string;
  onClose: () => void;
}

export function PrintTicket({
  open,
  mode,
  restaurant,
  table,
  order,
  items,
  menuItems,
  stationName,
  onClose,
}: PrintTicketProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const shortOrderId = order.id.slice(0, 8).toUpperCase();
  const printedAt = new Date().toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const allergens = Array.from(
    new Set(
      items.flatMap((i) => {
        const d = menuItems.find((m) => m.id === i.menu_item_id);
        return d?.allergens ?? [];
      })
    )
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="no-print fixed inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-sm rounded-3xl border border-[#26262C] bg-[#16161A] p-5 shadow-2xl">
        {/* Modal Controls (Hidden on Print) */}
        <div className="no-print mb-4 flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#F5F5F7]">
            {mode === "kot" ? "80mm Thermal KOT Preview" : "80mm Thermal Bill Preview"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F25C2A] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#26262C] p-1.5 text-[#A1A1AA] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable 80mm Thermal Sheet */}
        <div className="thermal-receipt-sheet mx-auto max-w-[320px] rounded-xl bg-white p-5 font-mono text-xs text-black shadow-inner">
          <div className="border-b-2 border-dashed border-black/40 pb-3 text-center">
            <p className="text-sm font-black uppercase tracking-wider">
              {restaurant.name}
            </p>
            <p className="mt-1 text-[11px] font-bold">
              {mode === "kot"
                ? `*** KITCHEN ORDER TICKET ***`
                : `*** TAX INVOICE / BILL ***`}
            </p>
            {stationName && (
              <p className="mt-0.5 text-xs font-extrabold uppercase">
                STATION: {stationName}
              </p>
            )}
          </div>

          <div className="space-y-0.5 border-b border-dashed border-black/40 py-2.5 text-[11px]">
            <div className="flex justify-between">
              <span className="font-bold">
                TABLE: {table ? `T${table.table_number} (${table.label})` : "Walk-in"}
              </span>
              <span>#{shortOrderId}</span>
            </div>
            <div className="flex justify-between text-black/75">
              <span>{printedAt}</span>
              <span className="uppercase">{order.status.replace("_", " ")}</span>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2 border-b border-dashed border-black/40 py-3">
            {items.map((item) => {
              const dish = menuItems.find((m) => m.id === item.menu_item_id);
              return (
                <div key={item.id} className="space-y-0.5">
                  <div className="flex justify-between gap-2 font-bold">
                    <span>
                      {item.quantity}x {dish?.name ?? "Dish"}
                    </span>
                    {mode === "bill" && (
                      <span>
                        {formatMoney(item.unit_price * item.quantity, restaurant.currency)}
                      </span>
                    )}
                  </div>
                  <p className="pl-4 text-[10px] text-black/80">
                    {item.size.toUpperCase()}
                    {item.spice_level ? ` | ${item.spice_level}` : ""} | {item.guest_name}
                  </p>
                </div>
              );
            })}
          </div>

          {/* KOT Allergen Box */}
          {mode === "kot" && allergens.length > 0 && (
            <div className="mt-3 border-2 border-black p-2 text-center text-[11px] font-black uppercase">
              ! ALLERGENS: {allergens.join(", ")} !
            </div>
          )}

          {/* Bill Totals & Wi-Fi Footer */}
          {mode === "bill" && (
            <>
              <div className="space-y-1 border-b border-dashed border-black/40 py-3 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatMoney(order.subtotal, restaurant.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax ({(restaurant.tax_rate * 100).toFixed(1)}%)</span>
                  <span>{formatMoney(order.tax_amount, restaurant.currency)}</span>
                </div>
                {order.tip_amount > 0 && (
                  <div className="flex justify-between">
                    <span>Tip</span>
                    <span>{formatMoney(order.tip_amount, restaurant.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-black/30 pt-1.5 text-sm font-black">
                  <span>GRAND TOTAL</span>
                  <span>{formatMoney(order.total_amount, restaurant.currency)}</span>
                </div>
                <div className="flex justify-between pt-1 text-[10px] font-bold uppercase">
                  <span>Payment</span>
                  <span>
                    {order.status === "paid"
                      ? `PAID (${order.payment_method ?? "Settled"})`
                      : order.payment_method ?? "UNPAID"}
                  </span>
                </div>
              </div>

              {restaurant.wifi_ssid && (
                <div className="pt-3 text-center text-[10px]">
                  <p className="font-bold">FREE GUEST WI-FI</p>
                  <p>
                    SSID: {restaurant.wifi_ssid}
                    {restaurant.wifi_password ? ` | PASS: ${restaurant.wifi_password}` : ""}
                  </p>
                </div>
              )}

              <p className="pt-2 text-center text-[10px] text-black/75">
                Thank you for dining with us!
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
