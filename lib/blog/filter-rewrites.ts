/**
 * Rewrites de los listados del blog con filtros o paginado. Los consume
 * `next.config.ts` (`beforeFiles`); viven acá, sin imports, para probarlos con
 * `node --test` (`scripts/blog/__tests__/filter-rewrites.test.ts`).
 */

/** Ruta interna de `/blog?…` y `/blog/[category]?…`. Nadie la enlaza. */
export const BLOG_FILTERS_PATH = "/blog-filtros";

/**
 * Parámetros que cambian el render de cada listado: los que lee
 * `parseBlogFilters`. En una categoría, `?category=` se ignora (manda el
 * path), así que esa URL se queda en la página estática. Si se suma un filtro,
 * va acá: si no, la página estática lo ignoraría en silencio.
 */
const INDEX_PARAMS = ["q", "page", "category"] as const;
const CATEGORY_PARAMS = ["q", "page"] as const;

type QueryRewrite = {
  source: string;
  has: { type: "query"; key: string }[];
  destination: string;
};

/**
 * Un rewrite por parámetro: dentro de un `has`, las condiciones son Y. La
 * query pasa sola al destino. Un parámetro vacío (`?q=`) no matchea y sale la
 * estática, que es lo mismo que se veía: vacío = sin filtro.
 *
 * `:category` es un solo segmento (las notas, `/blog/x/y`, no entran) y
 * excluye `rss.xml`, que es un route handler y no una categoría.
 */
export function blogFilterRewrites(): QueryRewrite[] {
  return [
    ...INDEX_PARAMS.map((key) => ({
      source: "/blog",
      has: [{ type: "query" as const, key }],
      destination: BLOG_FILTERS_PATH,
    })),
    ...CATEGORY_PARAMS.map((key) => ({
      source: "/blog/:category((?!rss\\.xml$)[^/]+)",
      has: [{ type: "query" as const, key }],
      destination: `${BLOG_FILTERS_PATH}/:category`,
    })),
  ];
}
