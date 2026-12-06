"use client";

import { useCallback, useEffect, useState } from "react";
import type { OrderItemSize } from "@/lib/types";

export interface CartItem {
  cartKey: string;
  menu_item_id: string;
  station_id: string | null;
  name: string;
  guest_name: string;
  quantity: number;
  size: OrderItemSize;
  spice_level: string | null;
  unit_price: number;
}

export function buildCartKey(
  menuItemId: string,
  guestName: string,
  size: OrderItemSize,
  spiceLevel: string | null
): string {
  return `${menuItemId}::${guestName}::${size}::${spiceLevel ?? "none"}`;
}

/**
 * Shared table cart persisted in localStorage and synchronized live across
 * multiple diners / browser tabs at the same table via BroadcastChannel.
 */
export function useTableCart(restaurantId?: string, tableId?: string) {
  const [items, setItems] = useState<CartItem[]>([]);
  const storageKey =
    restaurantId && tableId ? `tableos:cart:${restaurantId}:${tableId}` : null;

  const readCart = useCallback((): CartItem[] => {
    if (!storageKey || typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  }, [storageKey]);

  const persistAndBroadcast = useCallback(
    (next: CartItem[]) => {
      setItems(next);
      if (!storageKey || typeof window === "undefined") return;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel(storageKey);
        ch.postMessage(next);
        ch.close();
      }
    },
    [storageKey]
  );

  useEffect(() => {
    setItems(readCart());
    if (!storageKey || typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
      return;
    }
    const ch = new BroadcastChannel(storageKey);
    ch.onmessage = (e: MessageEvent<CartItem[]>) => {
      if (Array.isArray(e.data)) {
        setItems(e.data);
      }
    };
    return () => ch.close();
  }, [storageKey, readCart]);

  const addItem = useCallback(
    (item: Omit<CartItem, "cartKey">) => {
      const key = buildCartKey(
        item.menu_item_id,
        item.guest_name,
        item.size,
        item.spice_level
      );
      const current = readCart();
      const idx = current.findIndex((c) => c.cartKey === key);
      if (idx !== -1) {
        const next = [...current];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + item.quantity };
        persistAndBroadcast(next);
      } else {
        persistAndBroadcast([...current, { ...item, cartKey: key }]);
      }
    },
    [readCart, persistAndBroadcast]
  );

  const updateQuantity = useCallback(
    (cartKey: string, delta: number) => {
      const current = readCart();
      const next = current
        .map((c) => (c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0);
      persistAndBroadcast(next);
    },
    [readCart, persistAndBroadcast]
  );

  const clearCart = useCallback(() => {
    persistAndBroadcast([]);
  }, [persistAndBroadcast]);

  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);

  return {
    items,
    totalCount,
    subtotal,
    addItem,
    updateQuantity,
    clearCart,
  };
}
