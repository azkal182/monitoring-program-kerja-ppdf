"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

export type RealtimeStatus = "connecting" | "live" | "reconnecting";

export function useManagementRealtime(options?: { enabled?: boolean }) {
  const enabled = options?.enabled ?? true;
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RealtimeStatus>("connecting");
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || !("EventSource" in window)) {
      return;
    }

    const eventSource = new EventSource("/api/management/events");

    const scheduleRefresh = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
        queryClient.invalidateQueries({ queryKey: ["management-period"] });
        queryClient.invalidateQueries({ queryKey: ["management-periods"] });
        queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
        queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
        queryClient.invalidateQueries({ queryKey: ["rpk-workspace"] });
      }, 250);
    };

    const handleConnected = () => {
      setStatus("live");
    };

    const handleUpdate = () => {
      setStatus("live");
      scheduleRefresh();
    };

    eventSource.addEventListener("connected", handleConnected);
    eventSource.addEventListener("management-updated", handleUpdate);
    eventSource.onopen = () => {
      setStatus("live");
    };
    eventSource.onerror = () => {
      // Browser EventSource automatically retries with backoff
      setStatus("reconnecting");
    };

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      eventSource.removeEventListener("connected", handleConnected);
      eventSource.removeEventListener("management-updated", handleUpdate);
      eventSource.close();
    };
  }, [enabled, queryClient]);

  return { status };
}
