import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BlogCategoryPageView } from "@/components/blog/blog-category-page";
import { blogCategoryMetadata, loadBlogCategory } from "@/lib/blog/listing";
import { parseBlogFilters } from "@/lib/blog/query";
import { collectCategories, getPosts } from "@/lib/hygraph/posts";

type PageProps = {
  readonly params: Promise<{ category: string }>;
};

const NO_FILTERS = parseBlogFilters({});

/** Estática con revalidación, igual que `/blog` (ver `app/blog/page.tsx`). */
export const revalidate = 3600;

/**
 * Prerenderiza las categorías existentes. Una creada después en Hygraph se
 * genera en su primera visita (`dynamicParams` es `true` por defecto) y queda
 * cacheada: no exige un deploy.
 */
export async function generateStaticParams() {
  return collectCategories(await getPosts()).map((category) => ({ category: category.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return blogCategoryMetadata((await params).category, NO_FILTERS);
}

/**
 * `/blog/[category]` sin filtros. NO lee `searchParams`: `?q=` y `?page=` los
 * reescribe `next.config.ts` a `app/blog-filtros/[category]`.
 */
export default async function CategoryPage({ params }: PageProps) {
  const data = await loadBlogCategory((await params).category, NO_FILTERS);

  // Hygraph caído: ni un 404 ni un listado vacío pueden quedar en el cache.
  // `connection()` hace fallar la regeneración y queda la última versión buena.
  if (data === "no-posts") await connection();
  if (typeof data === "string") notFound();

  return <BlogCategoryPageView data={data} />;
}
