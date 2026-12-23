import { proxyOpointRequest } from "@/lib/server/otya-runtime";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  return proxyOpointRequest(request, "/v1/sales", {requireSameOrigin:true,maxBodyBytes:12000});
}
