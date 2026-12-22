import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { BlogIndexPageView } from "@/components/blog/blog-index-page";
import { blogIndexMetadata, loadBlogIndex } from "@/lib/blog/listing";
import { blogHref, parseBlogFilters } from "@/lib/blog/query";

type PageProps = {
  readonly searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/**
 * Esta ruta es `/blog` con búsqueda o paginado. Nadie la enlaza con este
 * nombre: la URL visible es siempre `/blog?…` (rewrite de `next.config.ts`,
 * ver `lib/blog/filter-rewrites.ts`), el canonical apunta a `/blog` y
 * `robots.ts` la excluye por si alguien la pide directo.
 */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  return blogIndexMetadata(parseBlogFilters(await searchParams));
}

/**
 * Dinámica (lee `searchParams`), con los `fetch` a Hygraph en el Data Cache.
 * Separada de `app/blog/page.tsx` para que la base siga siendo estática. Todo
 * se pide ANTES de renderizar, sin `<Suspense>`: así el 404 y el 308 salen con
 * su status real.
 */
export default async function BlogFiltrosPage({ searchParams }: PageProps) {
  const filters = parseBlogFilters(await searchParams);

  // `/blog?category=x` es la URL vieja de una categoría: hoy cada una es su
  // propia página (`/blog/x`). 308 para que links y señales pasen a la nueva.
  if (filters.category) permanentRedirect(blogHref(filters));

  const data = await loadBlogIndex(filters);
  if (!data) notFound();

  return <BlogIndexPageView data={data} />;
}
