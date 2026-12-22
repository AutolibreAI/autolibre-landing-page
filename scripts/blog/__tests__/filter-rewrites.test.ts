import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { blogFilterRewrites } from "../../../lib/blog/filter-rewrites.ts";

// Los mismos matchers que usa el server de Next para los rewrites: se prueba
// la regla real, no una copia de la expresión regular.
const require = createRequire(import.meta.url);
const { getPathMatch } = require("next/dist/shared/lib/router/utils/path-match");
const { matchHas, prepareDestination } = require(
  "next/dist/shared/lib/router/utils/prepare-destination",
);

/** Ruta interna que atiende la URL, o `null` si la atiende la página pública. */
function destination(href: string): string | null {
  const url = new URL(href, "https://x.test");
  const query = Object.fromEntries(url.searchParams);

  for (const rule of blogFilterRewrites()) {
    const params = getPathMatch(rule.source, { strict: true, removeUnnamedParams: true })(
      url.pathname,
    );
    const has = params && matchHas({ headers: {} }, query, rule.has);
    if (!has) continue;
    return prepareDestination({
      appendParamsToQuery: true,
      destination: rule.destination,
      params: { ...params, ...has },
      query,
    }).newUrl;
  }
  return null;
}

describe("blogFilterRewrites", () => {
  it("las páginas base quedan en la ruta estática", () => {
    for (const href of ["/blog", "/blog/seguros"]) {
      assert.equal(destination(href), null, href);
    }
  });

  it("los parámetros que no filtran (campañas) y los vacíos también", () => {
    for (const href of [
      "/blog?utm_source=x&gclid=1",
      "/blog/seguros?utm_source=x",
      "/blog?q=",
      "/blog?page=",
      // En una categoría manda el path: `?category=` se ignora.
      "/blog/seguros?category=mantenimiento",
    ]) {
      assert.equal(destination(href), null, href);
    }
  });

  it("los links con filtros (los que arma `blogHref`) van a la ruta de filtros", () => {
    assert.equal(destination("/blog?page=2"), "/blog-filtros");
    assert.equal(destination("/blog?q=vtv"), "/blog-filtros");
    assert.equal(destination("/blog?q=vtv&page=2"), "/blog-filtros");
    assert.equal(destination("/blog/seguros?page=2"), "/blog-filtros/seguros");
    assert.equal(destination("/blog/seguros?q=vtv"), "/blog-filtros/seguros");
  });

  it("la URL vieja `/blog?category=` también, para que salga el 308", () => {
    assert.equal(destination("/blog?category=seguros"), "/blog-filtros");
  });

  it("con parámetros de campaña de por medio, el filtro gana", () => {
    assert.equal(destination("/blog?utm_source=x&page=2"), "/blog-filtros");
  });

  it("no toca el feed, las notas ni otras rutas", () => {
    for (const href of [
      "/blog/rss.xml?page=2",
      "/blog/rss.xml?q=vtv",
      "/blog/seguros/una-nota?page=2",
      "/proveedores?q=vtv",
      "/blog-filtros?page=2",
    ]) {
      assert.equal(destination(href), null, href);
    }
  });
});
