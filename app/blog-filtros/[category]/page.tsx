import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogCategoryPageView } from "@/components/blog/blog-category-page";
import { blogCategoryMetadata, loadBlogCategory } from "@/lib/blog/listing";
import { parseBlogFilters } from "@/lib/blog/query";

type PageProps = {
  readonly params: Promise<{ category: string }>;
  readonly searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ category }, rawSearch] = await Promise.all([params, searchParams]);
  return blogCategoryMetadata(category, parseBlogFilters(rawSearch));
}

/**
 * `/blog/[category]` con búsqueda o paginado (ver `app/blog-filtros/page.tsx`:
 * misma idea, la URL visible sigue siendo `/blog/[category]?…`).
 */
export default async function BlogCategoryFiltrosPage({ params, searchParams }: PageProps) {
  const [{ category }, rawSearch] = await Promise.all([params, searchParams]);
  const data = await loadBlogCategory(category, parseBlogFilters(rawSearch));
  if (typeof data === "string") notFound();

  return <BlogCategoryPageView data={data} />;
}
