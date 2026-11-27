import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { safeHttpUrl } from "@/components/proveedores/partner-monogram";
import { PartnerProfileBody } from "@/components/proveedores/profile/partner-profile-body";
import { PartnerProfileHead } from "@/components/proveedores/profile/partner-profile-head";
import { PartnerRelated } from "@/components/proveedores/profile/partner-related";
import { PageShell } from "@/components/layout/page-shell";
import { ProviderBandSection } from "@/components/sections/home/provider-band";
import { JsonLd } from "@/components/seo/json-ld";
import {
  fetchPartnerBySlug,
  fetchPartners,
  fetchServiceCatalog,
  type PartnerDetail,
  type PartnerSummary,
} from "@/lib/autolibre-api";
import { partnerFamilies, partnerFaqs, partnerServiceGroups } from "@/lib/proveedores/profile";
import { PROVEEDORES_PATH, partnerPath } from "@/lib/proveedores/query";
import { partnerProfileContent } from "@/lib/content/partner-profile";
import { createMetadata } from "@/lib/seo/metadata";
import {
  breadcrumbSchema,
  faqPageSchema,
  graph,
  localBusinessSchema,
  organizationSchema,
  webPageSchema,
} from "@/lib/seo/schema";

/** Otros negocios de la misma familia, abajo del perfil. */
const RELATED_COUNT = 3;

type PageProps = {
  readonly params: Promise<{ slug: string }>;
};

/**
 * Sin perfiles prerenderizados al buildear: el build no depende de que el
 * backend esté arriba. Con `[]` y `dynamicParams` en `true` (default), cada
 * perfil se genera en su primer request y queda cacheado (ISR), y un negocio
 * nuevo no exige deploy. Ver `generate-static-params.md` en la doc de Next.
 */
export async function generateStaticParams() {
  return [];
}

/**
 * Una sola lectura del perfil por request, compartida por `generateMetadata`
 * y la página. `fetch` ya memoiza; `cache()` lo deja explícito y cubre el
 * caso de que el cliente deje de usar `fetch`.
 */
const getPartner = cache(fetchPartnerBySlug);

/**
 * El catalogo, o un error. Sin catalogo el perfil sale sin rubros, sin
 * familias en la meta description y sin relacionados: indexable pero pobre, y
 * con el `revalidate` de un dia del catalogo quedaria asi en el cache ISR todo
 * ese tiempo. Tirando, una regeneracion en segundo plano falla y Next sigue
 * sirviendo la ultima version buena (`incremental-static-regeneration.md` ›
 * Handling uncaught exceptions). Mismo criterio que `fetchPartnerBySlug`: un
 * backend caido no es un perfil sin rubros. El costo es un 500 en el primer
 * request de un perfil que todavia no estaba en cache, que es lo mismo que ya
 * pasa si lo que falla es el perfil. No afecta el build: no hay perfiles
 * prerenderizados (ver `generateStaticParams`).
 */
const getCatalog = cache(async () => {
  const catalog = await fetchServiceCatalog();
  if (catalog === null) {
    throw new Error("[proveedor] sin catalogo de servicios: no se regenera el perfil.");
  }
  return catalog;
});

/** Meta description: solo campos reales, única por negocio. */
function profileDescription(partner: PartnerDetail, familyNames: readonly string[]): string {
  return partnerProfileContent.metaDescription({
    name: partner.name,
    families: familyNames,
    coverageZone: partner.coverageZone,
  });
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const [lookup, catalog] = await Promise.all([getPartner(slug), getCatalog()]);

  // Un slug histórico (`moved`) redirige en la página: acá no hay nada que
  // indexar bajo la URL vieja.
  if (lookup?.status !== "found") {
    return { title: partnerProfileContent.notFound.meta.title, robots: { index: false } };
  }

  const { partner } = lookup;
  const families = partnerFamilies(partner, catalog).map((family) => family.name);
  const logoUrl = safeHttpUrl(partner.logoUrl);
  // Rubro principal: el primero de `categories` (el backend manda primero el
  // principal). Zona: la primera localidad, la misma que usa el mapa.
  const mainFamily = catalog.find((family) => family.slug === partner.categories[0])?.name ?? null;
  const zone = partner.coverageZone.split(",")[0]?.trim() || null;

  return createMetadata({
    title: partnerProfileContent.metaTitle({ name: partner.name, family: mainFamily, zone }),
    description: profileDescription(partner, families),
    path: partnerPath(partner.slug),
    // TODOS los perfiles encontrados se indexan (decisión de producto del
    // 2026-11-24), sin depender de `partner.indexable`: el backend hoy lo da
    // `true` solo con horarios cargados (0 de 26 negocios con dueño los
    // tienen), y eso dejaba la red entera con `noindex`. Pendiente: alinear
    // el backend. Todos van también al sitemap (`app/sitemap.ts`).
    index: true,
    // Medidas declaradas del logo: no se conocen (URL libre), así que se
    // declara el cuadrado en que se muestra. Sin logo, la OG del sitio.
    image: logoUrl ? { url: logoUrl, width: 512, height: 512, alt: partner.name } : undefined,
  });
}

/** Hasta tres negocios más de la familia, sin el actual. Falla en silencio. */
async function loadRelated(familySlug: string, currentSlug: string): Promise<PartnerSummary[]> {
  try {
    const result = await fetchPartners({ category: familySlug, page: 1, pageSize: RELATED_COUNT + 1 });
    return result.data.filter((partner) => partner.slug !== currentSlug).slice(0, RELATED_COUNT);
  } catch (error) {
    console.error("[proveedor] no se pudieron leer los negocios relacionados:", error);
    return [];
  }
}

/**
 * `/proveedores/[slug]`: el perfil público de un negocio de la red.
 *
 * Todo se pide ANTES de renderizar, sin `<Suspense>`: un slug desconocido
 * responde un 404 de verdad (con streaming el status ya habría salido 200,
 * ver `loading.md` › Status Codes), igual que `/proveedores`.
 */
export default async function PartnerProfilePage({ params }: PageProps) {
  const { slug } = await params;
  const [lookup, catalog] = await Promise.all([getPartner(slug), getCatalog()]);

  if (!lookup) notFound();
  // Slug histórico: el negocio cambió de slug y el backend informa el vigente.
  // Redirect permanente para que el link viejo (y su posicionamiento) pase al nuevo.
  if (lookup.status === "moved") permanentRedirect(partnerPath(lookup.slug));

  const { partner } = lookup;
  const families = partnerFamilies(partner, catalog);
  const familyNames = families.map((family) => family.name);
  const serviceGroups = partnerServiceGroups(partner, catalog);
  const faqs = partnerFaqs(partner);
  const firstFamily = families[0] ?? null;
  const related = firstFamily ? await loadRelated(firstFamily.slug, partner.slug) : [];
  const categoryNames = new Map(catalog.map((family) => [family.slug, family.name]));

  const path = partnerPath(partner.slug);
  const description = profileDescription(partner, familyNames);
  const { breadcrumb } = partnerProfileContent;
  const crumbs = [
    { name: breadcrumb.home, path: "/" },
    { name: breadcrumb.proveedores, path: PROVEEDORES_PATH },
    { name: partner.name, path },
  ];

  const schema = graph(
    organizationSchema(),
    webPageSchema({ name: partner.name, description, path }),
    breadcrumbSchema(crumbs),
    // Sin descripción propia del negocio, el nodo va sin `description`: la
    // meta description es un CTA nuestro, no un dato del negocio.
    localBusinessSchema({ partner, path }),
    ...(faqs.length > 0 ? [faqPageSchema(faqs)] : []),
  );

  return (
    <>
      {/* `currentPath` es el perfil y no `/proveedores`: el header deja marcado
          "Proveedores" como sección (`aria-current="true"`), no como la página
          actual (`"page"`), porque ese link lleva al directorio. */}
      <PageShell
        currentPath={path}
        actionBar
        actionBarLabel={partnerProfileContent.stickyBar.label}
        actionBarOptions={{
          quoteLabel: partnerProfileContent.stickyBar.quote,
          provider: { slug: partner.slug, whatsappHref: safeHttpUrl(partner.redirectLink) },
        }}
      >
        <PartnerProfileHead partner={partner} breadcrumbs={crumbs} familyNames={familyNames} />
        {/* Sin invitación al dueño ("¿Es tu taller?"): decisión de producto
            del 2026-11-05, el perfil no ofrece reclamarlo ni administrarlo.
            Los dueños de talleres que ya aparecen llegan por
            `/proveedores/registro` (aviso "¿Tu taller ya aparece?"). */}
        <PartnerProfileBody partner={partner} serviceGroups={serviceGroups} faqs={faqs} />
        {firstFamily && related.length > 0 ? (
          <PartnerRelated family={firstFamily} partners={related} categoryNames={categoryNames} />
        ) : null}
        <ProviderBandSection placement="profile_band" />
      </PageShell>

      <JsonLd schema={schema} />
    </>
  );
}
