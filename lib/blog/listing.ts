import type { Metadata } from "next";
import {
  PAGE_SIZE,
  blogHref,
  filterPosts,
  hasActiveFilter,
  paginate,
  type BlogFilters,
  type Page,
} from "@/lib/blog/query";
import { BLOG_PUBLIC } from "@/lib/blog/visibility";
import { blogContent } from "@/lib/content/blog";
import { getCategoryBySlug, type BlogCategoryDetail } from "@/lib/hygraph/categories";
import {
  collectCategories,
  getPosts,
  type BlogCategory,
  type BlogPostSummary,
} from "@/lib/hygraph/posts";
import { createMetadata } from "@/lib/seo/metadata";

/**
 * Datos y metadata de los listados del blog. Los comparten las rutas
 * estáticas (`app/blog`, `app/blog/[category]`) y las de los filtros
 * (`app/blog-filtros`): la única diferencia entre ellas es de dónde salen los
 * `filters`. La búsqueda y la paginación se resuelven en memoria sobre la
 * lista completa: con el volumen de un blog de marketing es más simple y no le
 * pega a Hygraph una vez por búsqueda.
 */

/** Notas mostradas en la columna lateral junto a la destacada. */
const LATEST_COUNT = 4;

export interface BlogIndexData {
  readonly filters: BlogFilters;
  readonly categories: readonly BlogCategory[];
  readonly featured: BlogPostSummary | null;
  readonly latest: readonly BlogPostSummary[];
  readonly grid: Page<BlogPostSummary>;
  /**
   * `true` si no llegó ninguna nota: Hygraph no contestó (`getPosts` devuelve
   * `[]`, nunca tira). Una ruta estática no puede dejar eso en el cache.
   */
  readonly noPosts: boolean;
}

export interface BlogCategoryData {
  readonly filters: BlogFilters;
  readonly categories: readonly BlogCategory[];
  readonly category: BlogCategoryDetail;
  readonly grid: Page<BlogPostSummary>;
}

/**
 * Cada página del listado es su propia URL canónica (`/blog?page=2` no
 * apunta a `/blog`: tiene otras notas). Una búsqueda (`?q=`) no se indexa:
 * son infinitas combinaciones de texto, contenido duplicado del listado.
 */
export function blogIndexMetadata({ q, page }: BlogFilters): Metadata {
  // `?page=2` en adelante: mismo listado, otras notas. Sin el sufijo, todas
  // las páginas repetirían el title y la description de la primera.
  const suffix = blogContent.pageSuffix(page);

  return createMetadata({
    title: `${blogContent.index.title}${suffix}`,
    description: `${blogContent.index.metaDescription}${suffix}`,
    path: blogHref({ page }),
    index: BLOG_PUBLIC && q === "",
  });
}

/**
 * El listado general, o `null` si la página pedida está fuera de rango: es
 * 404 y no la última página con otro número (si no, `?page=99` sería una URL
 * indexable duplicada, y hay infinitas).
 */
export async function loadBlogIndex(filters: BlogFilters): Promise<BlogIndexData | null> {
  const allPosts = await getPosts();
  const filtered = filterPosts(allPosts, filters);

  // La nota destacada y "Últimas notas" solo tienen sentido en la primera
  // página del listado completo: buscando, el resultado es una grilla lisa
  // (separar "la más nueva" la sacaría de los resultados).
  const showSpotlight = !hasActiveFilter(filters) && filters.page === 1;
  const rest = showSpotlight ? filtered.slice(1) : filtered;
  const grid = paginate(showSpotlight ? rest.slice(LATEST_COUNT) : filtered, filters.page, PAGE_SIZE);

  if (filters.page > grid.totalPages) return null;

  return {
    filters,
    categories: collectCategories(allPosts),
    featured: showSpotlight ? (filtered[0] ?? null) : null,
    latest: showSpotlight ? rest.slice(0, LATEST_COUNT) : [],
    grid,
    noPosts: allPosts.length === 0,
  };
}

/**
 * Una categoría existe si tiene al menos un post publicado (ver
 * `collectCategories`): una categoría vacía creada en Hygraph da 404 en vez
 * de una página sin contenido. Recién validado eso se piden sus datos
 * propios (bajada, SEO, texto pilar). Si la categoría todavía no está
 * publicada en Hygraph (el post la referencia igual), esos datos faltan y
 * la página cae a las plantillas de `blogContent.category`: no es un 404.
 */
async function getCategory(
  slug: string,
  posts: readonly BlogPostSummary[],
): Promise<BlogCategoryDetail | null> {
  const category = collectCategories(posts).find((item) => item.slug === slug);
  if (!category) return null;

  return (
    (await getCategoryBySlug(slug)) ?? {
      ...category,
      description: "",
      seo: { title: "", description: "" },
      content: null,
    }
  );
}

/** Bajada visible y meta description: la de Hygraph, o la plantilla genérica. */
export function categoryDescription(category: BlogCategoryDetail): string {
  return category.description || blogContent.category.description(category.name);
}

/** Metadata de una categoría. Mismas reglas de canonical e índice que el listado. */
export async function blogCategoryMetadata(
  slug: string,
  { q, page }: BlogFilters,
): Promise<Metadata> {
  const category = await getCategory(slug, await getPosts());
  if (!category) return { title: "Categoría no encontrada", robots: { index: false } };

  const suffix = blogContent.pageSuffix(page);

  return createMetadata({
    title: `${category.seo.title || blogContent.category.heading(category.name)}${suffix}`,
    description: `${category.seo.description || categoryDescription(category)}${suffix}`,
    path: blogHref({ category: category.slug, page }),
    index: BLOG_PUBLIC && q === "",
  });
}

/**
 * El listado de una categoría. `"not-found"` si no existe o la página está
 * fuera de rango; `"no-posts"` si no llegó ninguna nota (Hygraph caído): ahí
 * no se sabe si la categoría existe, y un 404 cacheado la sacaría del índice.
 */
export async function loadBlogCategory(
  slug: string,
  rawFilters: BlogFilters,
): Promise<BlogCategoryData | "not-found" | "no-posts"> {
  const allPosts = await getPosts();
  if (allPosts.length === 0) return "no-posts";

  const category = await getCategory(slug, allPosts);
  if (!category) return "not-found";

  // La categoría sale del path; un `?category=` suelto en la URL se ignora.
  const filters = { ...rawFilters, category: category.slug };
  const grid = paginate(filterPosts(allPosts, filters), filters.page, PAGE_SIZE);
  if (filters.page > grid.totalPages) return "not-found";

  return { filters, categories: collectCategories(allPosts), category, grid };
}
