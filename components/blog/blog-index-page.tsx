import { BlogAppBand } from "@/components/blog/blog-app-band";
import { BlogListingHeader } from "@/components/blog/blog-listing-header";
import { FeaturedPost } from "@/components/blog/featured-post";
import { LatestList } from "@/components/blog/latest-list";
import { MobileDownloadBar } from "@/components/blog/mobile-download-bar";
import { PostGridSection } from "@/components/blog/post-grid-section";
import { PageShell } from "@/components/layout/page-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { Section } from "@/components/ui/section";
import type { BlogIndexData } from "@/lib/blog/listing";
import { hasActiveFilter } from "@/lib/blog/query";
import { blogContent } from "@/lib/content/blog";
import {
  breadcrumbSchema,
  graph,
  organizationSchema,
  webPageSchema,
} from "@/lib/seo/schema";

const { index: copy } = blogContent;
const PATH = "/blog";
const GRID_ID = "guias";

const schema = graph(
  organizationSchema(),
  webPageSchema({
    name: copy.title,
    description: copy.metaDescription,
    path: PATH,
    type: "CollectionPage",
  }),
  breadcrumbSchema([
    { name: blogContent.breadcrumb.home, path: "/" },
    { name: blogContent.breadcrumb.blog, path: PATH },
  ]),
);

/**
 * La página `/blog` completa. La renderizan dos rutas con el MISMO árbol:
 *
 * - `app/blog/page.tsx`: la base, sin filtros. Estática (ISR): sale del CDN.
 * - `app/blog-filtros/page.tsx`: `?q=` o `?page=` (rewrite de
 *   `next.config.ts`, la URL visible sigue siendo `/blog?…`). Dinámica.
 */
export function BlogIndexPageView({ data }: { readonly data: BlogIndexData }) {
  const { filters, categories, featured, latest, grid } = data;
  const { items: gridPosts, page, totalPages } = grid;
  const isSearch = hasActiveFilter(filters);

  return (
    <>
      <PageShell currentPath={PATH} bottomBar={<MobileDownloadBar />}>
        <BlogListingHeader
          eyebrow={copy.eyebrow}
          heading={copy.heading}
          description={copy.description}
          categories={categories}
          activeCategory=""
          q={filters.q}
        />

        {featured ? (
          <Section spacing="md" aria-labelledby="destacada" className="bg-card pt-6 md:pt-10">
            <h2 id="destacada" className="sr-only">
              {blogContent.featured.srHeading}
            </h2>
            <div className="grid gap-16 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-12 xl:gap-20">
              <FeaturedPost post={featured} />
              <div className="lg:w-90 xl:w-105">
                <LatestList posts={latest} seeAllHref={`#${GRID_ID}`} />
              </div>
            </div>
          </Section>
        ) : null}

        {/* Sin notas para la grilla y sin búsqueda, la sección no va: con una
            destacada arriba, un "todavía no hay notas" la contradiría. */}
        {gridPosts.length > 0 || isSearch ? (
          <PostGridSection
            id={GRID_ID}
            heading={isSearch ? blogContent.grid.results(filters.q) : blogContent.grid.heading}
            subtitle={isSearch ? undefined : blogContent.grid.subtitle}
            posts={gridPosts}
            page={page}
            totalPages={totalPages}
            filters={{ q: filters.q, category: "" }}
            emptyFiltered={isSearch && gridPosts.length === 0}
          />
        ) : null}

        {!featured && !isSearch && gridPosts.length === 0 ? (
          <Section spacing="md">
            <p className="rounded-card bg-canvas p-10 text-center text-fg-muted">
              {blogContent.grid.emptyAll}
            </p>
          </Section>
        ) : null}

        <BlogAppBand placement="closing_cta" />
      </PageShell>

      <JsonLd schema={schema} />
    </>
  );
}
