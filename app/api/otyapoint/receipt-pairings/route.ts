import { proxyOpointRequest } from "@/lib/server/otya-runtime";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  return proxyOpointRequest(request, "/v1/receipt-pairings", {
    requireSameOrigin: true,
    maxBodyBytes: 1024,
  });
}
