"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeMessage, TenantSnapshot } from "../types";
import { getDataClient, getDataMode } from "./index";

export function useTenantSnapshot(slug: string) {
  const [snapshot, setSnapshot] = useState<TenantSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastEvent, setLastEvent] = useState<RealtimeMessage | null>(null);

  const client = getDataClient();
  const mode = getDataMode();

  const mountedRef = useRef(true);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await client.getTenantSnapshotBySlug(slug);
      if (!mountedRef.current) return;
      setSnapshot(data);
      setError(data ? null : `Restaurant "${slug}" not found.`);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load tenant.");
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [client, slug]);

  useEffect(() => {
    setLoading(true);
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const restaurantId = snapshot?.restaurant.id;
    if (!restaurantId) return;

    const unsubscribe = client.subscribeToRestaurant(restaurantId, (event) => {
      if (!mountedRef.current) return;
      setLastEvent(event);

      // Coalesce multi-table bursts (e.g., orders + order_items + floor_tables)
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        if (mountedRef.current) {
          void refresh();
        }
      }, 100);
    });

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      unsubscribe();
    };
  }, [client, snapshot?.restaurant.id, refresh]);

  return {
    snapshot,
    loading,
    error,
    mode,
    lastEvent,
    refresh,
    client,
  };
}
