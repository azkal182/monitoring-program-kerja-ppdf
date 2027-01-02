export type ManagementEventType =
  | "candidate_created"
  | "candidate_deleted"
  | "candidate_decided"
  | "cabinet_bulk_approved"
  | "cabinet_updated"
  | "cabinet_deleted"
  | "period_updated"
  | "period_ratified"
  | "period_unratified"
  | "midterm_changed"
  | "legacy_updated"
  | "rpk_updated";

export interface ManagementRealtimeEvent {
  type: ManagementEventType;
  periodId?: string;
  cabinetId?: string;
  timestamp: number;
}

type Listener = (event: ManagementRealtimeEvent) => void;

const globalForEvents = globalThis as unknown as {
  __managementEventListeners?: Set<Listener>;
};

function getListeners(): Set<Listener> {
  if (!globalForEvents.__managementEventListeners) {
    globalForEvents.__managementEventListeners = new Set<Listener>();
  }
  return globalForEvents.__managementEventListeners;
}

export function subscribeManagementEvents(listener: Listener): () => void {
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitManagementEvent(
  event: Omit<ManagementRealtimeEvent, "timestamp">
): void {
  const payload: ManagementRealtimeEvent = {
    ...event,
    timestamp: Date.now(),
  };

  for (const listener of getListeners()) {
    try {
      listener(payload);
    } catch {
      // Ignore individual subscriber errors so other clients stay connected
    }
  }
}
