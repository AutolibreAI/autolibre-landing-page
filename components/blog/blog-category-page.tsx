import { BlogAppBand } from "@/components/blog/blog-app-band";
import { BlogListingHeader } from "@/components/blog/blog-listing-header";
import { MobileDownloadBar } from "@/components/blog/mobile-download-bar";
import { PostGridSection } from "@/components/blog/post-grid-section";
import { RichText } from "@/components/blog/rich-text";
import { PageShell } from "@/components/layout/page-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { Section } from "@/components/ui/section";
import { categoryDescription, type BlogCategoryData } from "@/lib/blog/listing";
import { categoryPath } from "@/lib/blog/query";
import { blogContent } from "@/lib/content/blog";
import {
  breadcrumbSchema,
  graph,
  organizationSchema,
  webPageSchema,
} from "@/lib/seo/schema";

/**
 * Página de una categoría (`/blog/mantenimiento`): el hub de un tema. Junta
 * todas sus notas en una URL propia, indexable y con título propio — es la
 * página que puede rankear para "guías de mantenimiento del auto", y la que
 * el breadcrumb de cada nota declara como su padre.
 *
 * Como `BlogIndexPageView`, la renderizan dos rutas con el MISMO árbol:
 * `app/blog/[category]` (base, estática) y `app/blog-filtros/[category]`
 * (`?q=` o `?page=`, dinámica).
 */
export function BlogCategoryPageView({ data }: { readonly data: BlogCategoryData }) {
  const { filters, categories, category, grid } = data;
  const { items, page, totalPages } = grid;

  const heading = blogContent.category.heading(category.name);
  const description = categoryDescription(category);
  // La meta description (y la del JSON-LD) prioriza la de `seo`; la bajada
  // visible no: es texto para el lector, no para Google.
  const metaDescription = category.seo.description || description;
  const path = categoryPath(category.slug);
  // El texto pilar va solo en la página 1 sin búsqueda: en `?page=2` o en
  // los resultados sería contenido duplicado.
  const pillar = page === 1 && filters.q === "" ? category.content : null;
  const trail = [
    { name: blogContent.breadcrumb.home, path: "/" },
    { name: blogContent.breadcrumb.blog, path: "/blog" },
    { name: category.name, path },
  ];

  const schema = graph(
    organizationSchema(),
    webPageSchema({
      name: heading,
      description: metaDescription,
      path,
      type: "CollectionPage",
    }),
    breadcrumbSchema(trail),
  );

  return (
    <>
      <PageShell currentPath={path} bottomBar={<MobileDownloadBar />}>
        <BlogListingHeader
          heading={heading}
          description={description}
          breadcrumbs={trail}
          categories={categories}
          activeCategory={category.slug}
          q={filters.q}
        />

        <PostGridSection
          heading={
            filters.q ? blogContent.grid.results(filters.q) : blogContent.grid.headingInCategory
          }
          posts={items}
          page={page}
          totalPages={totalPages}
          filters={{ q: filters.q, category: category.slug }}
          emptyFiltered={items.length === 0}
        />

        {pillar ? (
          <Section spacing="md" aria-labelledby="guia-titulo" className="bg-card">
            <div className="max-w-180">
              <h2 id="guia-titulo" className="text-3xl leading-tight text-fg md:text-4xl">
                {blogContent.category.pillarHeading(category.name)}
              </h2>
              {/* `nested`: los headings del editor bajan a `h3`+, colgados
                  de este `h2`. */}
              <div className="mt-8 [&>:first-child]:mt-0">
                <RichText content={pillar.raw} references={pillar.references} nested />
              </div>
            </div>
          </Section>
        ) : null}

        <BlogAppBand placement="closing_cta" />
      </PageShell>

      <JsonLd schema={schema} />
    </>
  );
}
