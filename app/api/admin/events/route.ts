import type { NextRequest } from 'next/server';
import { currentAdmin } from '@/lib/auth';
import { liveState, onDataChange, type Live } from '@/lib/data-events';

export const maxDuration = 300;
const STREAM_FOR = 4.5 * 60 * 1000; // then the browser reconnects, which also checks the login again

/** Server-sent events: tells an open admin page when listings or enquiries changed in the database. */
export async function GET(req: NextRequest) {
  if (!(await currentAdmin())) return Response.json({ error: 'Sign in as an admin first' }, { status: 401 });
  let stop = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const write = (text: string) => { try { controller.enqueue(encoder.encode(text)); } catch { stop(); } };
      const send = (live: Live) => write(`data: ${JSON.stringify(live)}\n\n`);
      const off = onDataChange(send);
      const beat = setInterval(() => write(': still here\n\n'), 25_000);
      const end = setTimeout(() => stop(), STREAM_FOR);
      stop = () => {
        stop = () => {};
        off(); clearInterval(beat); clearTimeout(end);
        try { controller.close(); } catch { /* the browser already left */ }
      };
      req.signal.addEventListener('abort', () => stop());
      if (req.signal.aborted) return stop();
      // The current state first, so a page that was open before this connection notices what it missed.
      liveState().then(send, error => { console.error('Live state failed', error); stop(); });
    },
    cancel() { stop(); },
  });
  // no-transform: compression would hold events back
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' } });
}
