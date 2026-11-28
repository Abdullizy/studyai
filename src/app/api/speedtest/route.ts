import { randomBytes } from "crypto";
export const dynamic = "force-dynamic";
// 300 KB is still enough to tell a 2 Mbps connection from a broken one, but this endpoint
// gets hit repeatedly (see entry-flow.tsx's background re-check loop) so smaller matters:
// less of the exact mobile data the network test exists to protect gets spent just testing it.
export function GET() {
  return new Response(new Uint8Array(randomBytes(300 * 1024)), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
}
