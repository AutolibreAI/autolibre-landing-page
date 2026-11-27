import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProveedoresPageView } from "@/components/proveedores/proveedores-page";
import { providersDirectoryContent } from "@/lib/content/providers-directory";
import { loadDirectory } from "@/lib/proveedores/directory";
import { PROVEEDORES_PATH, directoryIndexing } from "@/lib/proveedores/query";
import { createMetadata } from "@/lib/seo/metadata";

const { title, description, pageSuffix } = providersDirectoryContent.meta;

type PageProps = {
  readonly searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/**
 * Esta ruta es `/proveedores` con filtros o paginado. Nadie la enlaza con este
 * nombre: la URL visible es siempre `/proveedores?…` (rewrite de
 * `next.config.ts`) y `robots.ts` la excluye por si alguien la pide directo.
 * Qué se indexa y con qué canonical lo decide `directoryIndexing`: la página
 * N sola es indexable con canonical propio, una búsqueda (`?q=`) es
 * `noindex, follow`, y un recorte por rubro o zona apunta a `/proveedores`.
 */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const indexing = directoryIndexing(await searchParams);

  if (indexing.kind === "page") {
    const suffix = pageSuffix(indexing.pagina);
    return createMetadata({
      title: `${title}${suffix}`,
      description: `${description}${suffix}`,
      path: indexing.path,
    });
  }
  if (indexing.kind === "search") {
    return createMetadata({ title, description, path: indexing.path, index: false, follow: true });
  }
  return createMetadata({ title, description, path: PROVEEDORES_PATH });
}

/**
 * `/proveedores?rubro=…&zona=…&q=…&pagina=…`: el directorio con filtros o
 * paginado. Dinámica (lee `searchParams`), pero barata: todos los `fetch` del
 * directorio van al Data Cache (1 h), salvo la búsqueda por nombre (`q`, texto
 * libre: no se cachea). Separada de la página base para que la base siga
 * siendo estática (ver `app/proveedores/page.tsx`).
 *
 * Todo se pide ANTES de renderizar, sin `<Suspense>`: una `?pagina=` fuera de
 * rango responde un 404 de verdad (con streaming el status ya habría salido
 * 200, ver `loading.md` › Status Codes).
 */
export default async function ProveedoresFiltrosPage({ searchParams }: PageProps) {
  const data = await loadDirectory(await searchParams);

  // Fuera de rango es 404 y no la última página con otro número: si no,
  // `?pagina=99` sería una URL duplicada (y hay infinitas). Un rubro sin
  // negocios (`totalPages` 0) igual tiene su página 1: el estado vacío.
  if (data.result && data.filters.pagina > Math.max(1, data.result.totalPages)) notFound();

  return <ProveedoresPageView data={data} />;
}
