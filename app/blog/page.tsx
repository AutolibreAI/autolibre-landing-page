import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BlogIndexPageView } from "@/components/blog/blog-index-page";
import { blogIndexMetadata, loadBlogIndex } from "@/lib/blog/listing";
import { parseBlogFilters } from "@/lib/blog/query";

const NO_FILTERS = parseBlogFilters({});

/** La base, sin filtros. La de `?q=` y `?page=` la arma `app/blog-filtros`. */
export const metadata: Metadata = blogIndexMetadata(NO_FILTERS);

/**
 * Estática con revalidación (ISR): NO lee `searchParams` (eso la volvería
 * dinámica, `page.md` › searchParams). Se regenera a lo sumo cada hora, la
 * misma ventana que los `fetch` a Hygraph, o al instante con el tag `hygraph`
 * (`/api/revalidate` al publicar). Las URLs con `?q=`, `?page=` o `?category=`
 * las reescribe `next.config.ts` a `app/blog-filtros` ANTES de llegar acá;
 * cualquier otro parámetro (`utm_*`, `gclid`) sale de esta misma página.
 */
export const revalidate = 3600;

/** `/blog`: el listado de notas, sin filtros. */
export default async function BlogPage() {
  const data = await loadBlogIndex(NO_FILTERS);
  if (!data) notFound();

  // Sin notas, Hygraph no contestó: el listado vacío NO puede quedar en el
  // cache una hora. Mismo recurso que `/proveedores`: al regenerar,
  // `connection()` hace fallar la regeneración y Next sigue sirviendo la
  // última versión buena; en el build, la ruta queda dinámica ese deploy.
  if (data.noPosts) await connection();

  return <BlogIndexPageView data={data} />;
}
