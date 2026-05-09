// Minimal helpers for emitting Server-Sent Events from a route handler.
//
// Usage:
//   const stream = sseStream(async (send) => {
//     await send({ type: "step", kind: "ack.sent", body: "..." });
//     ...
//     await send({ type: "done", summary: "..." });
//   });
//   return new Response(stream, { headers: sseHeaders });

export const sseHeaders: HeadersInit = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
};

export function sseStream<T>(
  producer: (send: (event: T) => Promise<void>) => Promise<void>,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = async (event: T) => {
        const payload = `data: ${JSON.stringify(event)}\n\n`;
        controller.enqueue(encoder.encode(payload));
      };
      try {
        await producer(send);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "internal error";
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "error", message: msg })}\n\n`));
      } finally {
        controller.close();
      }
    },
  });
}
