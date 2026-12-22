"use client";

import { useEffect, useState } from "react";

import { normalizedProducts, searchLoadedProducts, type Product } from "./catalog-data";

type Result = { state: "loading" } | { state: "failed" } | { state: "denied" } | { state: "loaded"; products: Product[] };

export default function ProductCatalog({ companyId }: { companyId: string }) {
  const [result, setResult] = useState<Result>({ state: "loading" });
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setResult({ state: "failed" });
    }, 12000);
    setResult({ state: "loading" });
    const query = new URLSearchParams({ view: "products", companyId });
    void (async () => {
      try {
        const response = await fetch("/api/otyapoint/browser-views?" + query, { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        if (response.status === 403) { if (!controller.signal.aborted) setResult({ state: "denied" }); return; }
        if (!response.ok) throw new Error("catalog_unavailable");
        const body = await response.json();
        const products = normalizedProducts(body?.data);
        if (!controller.signal.aborted) setResult({ state: "loaded", products });
      } catch {
        if (!controller.signal.aborted) setResult({ state: "failed" });
      } finally { window.clearTimeout(timeout); }
    })();
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [companyId, revision]);

  const matches = result.state === "loaded" ? searchLoadedProducts(result.products, search) : [];
  const visible = matches.slice(0, 100);
  return <section className="panel">
    <div className="panel-head">
      <div><h2>Product catalog</h2><p>Products available in your current company scope.</p></div>
      <button className="button" disabled={result.state === "loading"} onClick={() => { setResult({ state: "loading" }); setRevision(old => old + 1); }}>Refresh</button>
    </div>
    {result.state === "loading" ? <p role="status">Loading products…</p> : result.state === "denied" ? <p role="status">Your company role or work assignment does not provide catalog access.</p> : result.state === "failed" ? <p role="alert">Product catalog is unavailable. Try refreshing.</p> : result.products.length === 0 ? <p>No products in your current company scope.</p> :
      <><label htmlFor="catalog-search">Search loaded products</label><input id="catalog-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Product name or SKU" />
      <p role="status">{visible.length} of {matches.length} matching loaded products shown.{result.products.length >= 100 ? " More products may exist outside this view." : ""}</p>
      {visible.length === 0 ? <p>No loaded products match your search.</p> : <div className="table-wrap" tabIndex={0} role="region" aria-label="Product catalog"><table><thead><tr><th scope="col">Product</th><th scope="col">SKU</th><th scope="col">Unit</th><th scope="col">Status</th></tr></thead><tbody>
      {visible.map(product => <tr key={product.id}><td>{product.name || "—"}</td><td>{product.sku || "—"}</td><td>{product.unit_of_measure || "—"}</td><td>{product.status || "—"}</td></tr>)}
      </tbody></table></div>}</>}
  </section>;
}
