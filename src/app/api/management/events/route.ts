import { NextRequest } from "next/server";
import { Role } from "@/generated/prisma/enums";
import { requireManagementRole } from "@/server/management";
import {
  subscribeManagementEvents,
  type ManagementRealtimeEvent,
} from "@/server/management-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEARTBEAT_INTERVAL_MS = 25_000;

export async function GET(request: NextRequest) {
  const authResult = await requireManagementRole([
    Role.ADMIN,
    Role.KOORDINATOR,
  ]);
  if (authResult.error) return authResult.error;

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          teardown();
        }
      };

      const onEvent = (event: ManagementRealtimeEvent) => {
        safeEnqueue(
          `event: management-updated\ndata: ${JSON.stringify(event)}\n\n`
        );
      };

      const unsubscribe = subscribeManagementEvents(onEvent);

      const heartbeat = setInterval(() => {
        safeEnqueue(`: ping ${Date.now()}\n\n`);
      }, HEARTBEAT_INTERVAL_MS);

      const teardown = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        request.signal.removeEventListener("abort", teardown);
        try {
          controller.close();
        } catch {
          // Controller already closed
        }
      };

      cleanup = teardown;
      request.signal.addEventListener("abort", teardown, { once: true });

      // Send initial handshake event so client marks status as "live" immediately
      safeEnqueue(
        `event: connected\ndata: ${JSON.stringify({ ok: true, timestamp: Date.now() })}\n\n`
      );
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
