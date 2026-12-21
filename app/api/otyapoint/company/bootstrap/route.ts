// Otya is a pre-provisioned private company. Browser requests must never create companies.
export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  return Response.json({ error: "company_creation_disabled" }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
