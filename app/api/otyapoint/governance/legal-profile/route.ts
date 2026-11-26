import { proxyOpointRequest } from "@/lib/server/otya-runtime";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return proxyOpointRequest(request, "/v1/governance/legal-profile");
}

export async function PUT(request: Request): Promise<Response> {
  return proxyOpointRequest(request, "/v1/governance/legal-profile", {
    requireSameOrigin: true,
    maxBodyBytes: 8_192,
  });
}
