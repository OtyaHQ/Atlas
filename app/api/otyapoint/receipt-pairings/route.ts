// Retired: account receipts are assigned only within the completed sale transaction.
export const dynamic = "force-dynamic";
export async function POST() {
  return Response.json({error:"receipt_pairing_retired"},{status:410,headers:{"cache-control":"no-store"}});
}
