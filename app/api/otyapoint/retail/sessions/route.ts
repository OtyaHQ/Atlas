import { proxyOpointRequest } from "@/lib/server/otya-runtime";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return proxyOpointRequest(request, "/v1/cash/sessions");
}
