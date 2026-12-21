"use client";

import { useEffect, useState } from "react";

type Product = { id: string; name?: string; sku?: string; unit_of_measure?: string; status?: string };
type Result = { state: "loading" } | { state: "failed" } | { state: "denied" } | { state: "loaded"; products: Product[] };

export default function ProductCatalog({ companyId }: { companyId: string }) {
  const [result, setResult] = useState<Result>({ state: "loading" });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setResult({ state: "loading" });
    const query = new URLSearchParams({ view: "products", companyId });
    void (async () => {
      try {
        const response = await fetch("/api/otyapoint/browser-views?" + query, { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        if (response.status === 403) { if (!controller.signal.aborted) setResult({ state: "denied" }); return; }
        if (!response.ok) throw new Error("catalog_unavailable");
        const body = await response.json();
        if (!Array.isArray(body.data) || body.data.some((row: Product) => !row || typeof row.id !== "string")) throw new Error("invalid_catalog");
        if (!controller.signal.aborted) setResult({ state: "loaded", products: body.data });
      } catch {
        if (!controller.signal.aborted) setResult({ state: "failed" });
      }
    })();
    return () => controller.abort();
  }, [companyId, revision]);

  return <section className="panel">
    <div className="panel-head">
      <div><h2>Product catalog</h2><p>Products available in your current company scope.</p></div>
      <button className="button" disabled={result.state === "loading"} onClick={() => { setResult({ state: "loading" }); setRevision(old => old + 1); }}>Refresh</button>
    </div>
    {result.state === "loading" ? <p role="status">Loading products…</p> : result.state === "denied" ? <p role="status">Your company role or work assignment does not provide catalog access.</p> : result.state === "failed" ? <p role="alert">Product catalog is unavailable. Try refreshing.</p> : result.products.length === 0 ? <p>No products in your current company scope.</p> :
      <div className="table-wrap" tabIndex={0} aria-label="Product catalog"><table><thead><tr><th>Product</th><th>SKU</th><th>Unit</th><th>Status</th></tr></thead><tbody>
      {result.products.slice(0, 100).map(product => <tr key={product.id}><td>{product.name || "—"}</td><td>{product.sku || "—"}</td><td>{product.unit_of_measure || "—"}</td><td>{product.status || "—"}</td></tr>)}
      </tbody></table></div>}
  </section>;
}
