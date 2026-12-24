export type Product = { id: string; name?: string; sku?: string; barcode?: string; selling_amount?: number; unit_of_measure?: string; status?: string };
export function normalizedProducts(value: unknown): Product[] {
  if (!Array.isArray(value)) throw new Error("invalid_catalog");
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("invalid_catalog");
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string" || !row.id.trim() || seen.has(row.id)) throw new Error("invalid_catalog");
    seen.add(row.id);
    const safeText = (v: unknown) => typeof v === "string" ? v : undefined;
    const price = row.currency === "UGX" && typeof row.selling_amount === "number" && Number.isSafeInteger(row.selling_amount) && row.selling_amount >= 0 ? row.selling_amount : undefined;
    return { id: row.id, name: safeText(row.name), sku: safeText(row.sku), barcode: safeText(row.barcode), selling_amount: price, unit_of_measure: safeText(row.unit_of_measure), status: safeText(row.status) };
  });
}
export function searchLoadedProducts(products: Product[], search: string): Product[] {
  const term = search.trim().toLocaleLowerCase();
  return products.filter(product => !term || [product.name, product.sku, product.barcode, product.unit_of_measure, product.status].some(value => value?.toLocaleLowerCase().includes(term)));
}
