import { siteConfig } from "@/lib/seo/config";
import type { PartnerDetail } from "@/lib/autolibre-api";
import { ABOUT_COPY_READY, aboutContent } from "@/lib/content/about";
import { allFaqItems } from "@/lib/content/faq";
import { productFacts } from "@/lib/content/product-facts";
import { businessTypeFor } from "@/lib/provider-profile/business-type";
import { trimDescription } from "@/lib/provider-profile/present";

/**
 * Builders de structured data. Devuelven objetos planos; el renderizado
 * (y el escapeo) lo hace `<JsonLd />`.
 *
 * Los nodos que se repiten en varias páginas usan `@id` para que Google
 * los una en un solo grafo en vez de leerlos como entidades distintas.
 */

const ORGANIZATION_ID = `${siteConfig.url}/#organization`;
const WEBSITE_ID = `${siteConfig.url}/#website`;

/**
 * `@id` estable de una persona del equipo. Vive en `/sobre-nosotros`, que es
 * la página que la presenta: así `founder`/`employee` del `Organization` y el
 * nodo `Person` se unen en una sola entidad.
 */
export function personId(id: string) {
  return `${siteConfig.url}/sobre-nosotros#${id}`;
}

/**
 * Fundadores con copy real (`ABOUT_COPY_READY`): con nombres de relleno serían
 * entidades inventadas. Van en el `Organization` de TODAS las páginas, no solo
 * en `/sobre-nosotros`: el nodo es uno solo (`@id`) y la home es la que más
 * se lee (auditoría SEO del 2026-12-01). Los `Person` viven en
 * `/sobre-nosotros`; acá se referencian por `@id`.
 */
const FOUNDER_IDS = (ABOUT_COPY_READY ? aboutContent.team.members : [])
  .filter((m) => m.founder)
  .map((m) => personId(m.id));

type OrganizationExtras = {
  /** `@id` (ver `personId`) de los fundadores. */
  founderIds?: readonly string[];
  /** `@id` del resto del equipo. */
  employeeIds?: readonly string[];
  /** Fecha ISO de fundación. Solo si es real: sin dato, no se emite. */
  foundingDate?: string;
};

/**
 * Sin argumentos es la organización de siempre (todas las páginas), con
 * fundadores y fecha de fundación. La página "Sobre nosotros" le suma el
 * equipo: cada campo sale solo si tiene valor.
 */
export function organizationSchema({
  founderIds = FOUNDER_IDS,
  employeeIds = [],
  foundingDate = aboutContent.foundingDate,
}: OrganizationExtras = {}) {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    /**
     * El mismo nombre principal que el `WebSite` (auditoría del 2026-12-01):
     * con "AutoLibre.AI" acá y "AutoLibre" allá, la entidad tenía dos nombres.
     * La marca con dominio queda como `alternateName`. No va `legalName`: la
     * SAS está en formación y todavía no hay razón social.
     */
    name: siteConfig.name,
    alternateName: siteConfig.legalName,
    url: siteConfig.url,
    // Definición canónica completa (`productFacts`): la misma de la FAQ y de `llms.txt`.
    description: productFacts.definitionNeutral,
    disambiguatingDescription: productFacts.disambiguation,
    foundingLocation: { "@type": "Place", name: productFacts.foundingLocation },
    /**
     * Google pide el logo como `ImageObject` con dimensiones declaradas: sin
     * width/height tiene que descargar la imagen para saber si cumple el
     * mínimo de 112x112, y mientras tanto no lo muestra. Apunta al asset
     * cuadrado — el isotipo original es 450x407 y el recorte lo deformaba.
     */
    logo: {
      "@type": "ImageObject",
      "@id": `${siteConfig.url}/#logo`,
      url: `${siteConfig.url}${siteConfig.logo.url}`,
      contentUrl: `${siteConfig.url}${siteConfig.logo.url}`,
      width: siteConfig.logo.width,
      height: siteConfig.logo.height,
      caption: siteConfig.legalName,
    },
    image: { "@id": `${siteConfig.url}/#logo` },
    email: siteConfig.contact.email,
    telephone: siteConfig.contact.phoneE164,
    sameAs: [...siteConfig.social],
    areaServed: { "@type": "Country", name: "Argentina" },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      telephone: siteConfig.contact.phoneE164,
      email: siteConfig.contact.email,
      availableLanguage: "Spanish",
      areaServed: "AR",
    },
    ...(foundingDate ? { foundingDate } : {}),
    ...(founderIds.length > 0
      ? { founder: founderIds.map((id) => ({ "@id": id })) }
      : {}),
    ...(employeeIds.length > 0
      ? { employee: employeeIds.map((id) => ({ "@id": id })) }
      : {}),
  };
}

/**
 * Una persona del equipo. `sameAs` son sus perfiles públicos (LinkedIn): le
 * confirman a buscadores y LLMs que es la misma persona.
 */
export function personSchema({
  id,
  name,
  jobTitle,
  sameAs = [],
}: {
  /** `@id` completo (ver `personId`). */
  id: string;
  name: string;
  jobTitle: string;
  sameAs?: readonly string[];
}) {
  return {
    "@type": "Person",
    "@id": id,
    name,
    jobTitle,
    worksFor: { "@id": ORGANIZATION_ID },
    ...(sameAs.length > 0 ? { sameAs: [...sameAs] } : {}),
  };
}

export function websiteSchema() {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: siteConfig.url,
    /**
     * De acá sale el "site name" que Google muestra arriba del resultado, en
     * lugar del dominio pelado. Va el nombre corto: `legalName` queda como
     * `alternateName` para que el algoritmo tenga las dos variantes.
     */
    name: siteConfig.name,
    alternateName: siteConfig.legalName,
    description: productFacts.definitionNeutral,
    inLanguage: siteConfig.lang,
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/**
 * La app. `@id` estable porque sale en más de una página (Home y `/descarga`):
 * así Google une los dos nodos en una sola entidad.
 */
export function softwareApplicationSchema() {
  return {
    "@type": "SoftwareApplication",
    "@id": `${siteConfig.url}/#app`,
    name: siteConfig.name,
    description: productFacts.app.description,
    applicationCategory: "AutomotiveApplication",
    operatingSystem: "iOS, Android",
    url: siteConfig.url,
    inLanguage: siteConfig.lang,
    publisher: { "@id": ORGANIZATION_ID },
    /**
     * Las fichas de tienda van como `downloadUrl` y también en `sameAs`: lo
     * primero le dice a Google dónde se instala, lo segundo le confirma que
     * esas dos fichas y este sitio son la misma entidad.
     */
    downloadUrl: [siteConfig.stores.appStore, siteConfig.stores.playStore],
    installUrl: [siteConfig.stores.appStore, siteConfig.stores.playStore],
    // `sameAs` identifica la entidad: la ficha canónica, sin el referrer de
    // instalación que llevan `downloadUrl`/`installUrl`.
    sameAs: [siteConfig.stores.appStore, siteConfig.stores.playStoreListing],
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "ARS",
      availability: "https://schema.org/InStock",
    },
  };
}

/**
 * `FAQPage` a partir de preguntas VISIBLES en la página que lo declara: Google
 * exige que el structured data coincida con lo que ve el usuario. Sin
 * argumento usa la FAQ de la home; `/pedido` le pasa la suya.
 */
export function faqPageSchema(
  items: readonly { question: string; answer: string }[] = allFaqItems,
) {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

export function breadcrumbSchema(
  trail: readonly { name: string; path: string }[],
) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: `${siteConfig.url}${crumb.path === "/" ? "" : crumb.path}`,
    })),
  };
}

export function webPageSchema({
  name,
  description,
  path,
  type = "WebPage",
  lastReviewed,
}: {
  name: string;
  description: string;
  path: string;
  /**
   * ISO `YYYY-MM-DD` de la última revisión del contenido contra sus fuentes
   * (las notas del blog con `reviewedAt`). Sin dato, no se emite.
   */
  lastReviewed?: string;
  /**
   * `CollectionPage` para los listados (blog y categorías). `AboutPage` para
   * "Sobre nosotros": además la ata a la organización con `about`.
   */
  type?: "WebPage" | "CollectionPage" | "AboutPage";
}) {
  return {
    "@type": type,
    "@id": `${siteConfig.url}${path === "/" ? "" : path}#webpage`,
    url: `${siteConfig.url}${path === "/" ? "" : path}`,
    name,
    description,
    inLanguage: siteConfig.lang,
    isPartOf: { "@id": WEBSITE_ID },
    ...(type === "AboutPage" ? { about: { "@id": ORGANIZATION_ID } } : {}),
    ...(lastReviewed ? { lastReviewed } : {}),
  };
}

export function blogPostingSchema({
  title,
  description,
  path,
  datePublished,
  dateModified,
  authorName,
  imageUrl,
  keywords = [],
}: {
  title: string;
  description: string;
  path: string;
  datePublished: string;
  /**
   * Última edición o revisión (ver `postModifiedDate`); sin ella se usa
   * `datePublished`, que es lo que pide Google.
   */
  dateModified?: string;
  /**
   * Firma de la nota. Si es la marca (`siteConfig.name`, el default de los
   * posts sin autor), el autor es la organización del grafo; si no, `Person`.
   */
  authorName: string;
  /** URL absoluta de la portada; se omite si el post no tiene. */
  imageUrl?: string;
  /** Tags del post; van como `keywords` separados por coma, si hay. */
  keywords?: readonly string[];
}) {
  const url = `${siteConfig.url}${path}`;

  return {
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    headline: title,
    description,
    url,
    mainEntityOfPage: { "@id": `${url}#webpage` },
    datePublished,
    dateModified: dateModified || datePublished,
    inLanguage: siteConfig.lang,
    ...(imageUrl ? { image: imageUrl } : {}),
    ...(keywords.length > 0 ? { keywords: keywords.join(", ") } : {}),
    // Referencia por `@id` y no un nodo nuevo: así el autor ES el
    // `Organization` del grafo (con logo, redes y contacto) y no una persona
    // llamada "AutoLibre".
    author:
      authorName === siteConfig.name
        ? { "@id": ORGANIZATION_ID }
        : { "@type": "Person", name: authorName },
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/**
 * `ItemList` de los elementos VISIBLES en un listado (ej. los negocios de
 * `/proveedores`): cada uno con su nombre y la URL de su página. Se ata a la
 * página que lo muestra con `mainEntity`, vía el `@id` de `webPageSchema`.
 * `startPosition` es la posición del primero en el listado completo (en la
 * página 2 de 24, arranca en 25).
 */
export function itemListSchema({
  name,
  path,
  items,
  startPosition = 1,
  numberOfItems,
}: {
  name: string;
  /** Path de la página que muestra la lista. */
  path: string;
  items: readonly { name: string; path: string }[];
  startPosition?: number;
  /** Total del listado completo (no solo de esta página). */
  numberOfItems?: number;
}) {
  const pageUrl = `${siteConfig.url}${path === "/" ? "" : path}`;

  return {
    "@type": "ItemList",
    "@id": `${pageUrl}#itemlist`,
    name,
    mainEntityOfPage: { "@id": `${pageUrl}#webpage` },
    numberOfItems: numberOfItems ?? items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: startPosition + index,
      name: item.name,
      url: `${siteConfig.url}${item.path}`,
    })),
  };
}

/** Solo `http(s)`: lo mismo que `safeHttpUrl` hace con el logo en el perfil. */
function httpUrl(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
}

/**
 * Un negocio de la red (`/proveedores/[slug]`). El `@type` es el subtipo real
 * de schema.org según su rubro principal (`AutoRepair`, `TireShop`,
 * `AutoBodyShop`, `AutoPartsStore`…, ver `businessTypeFor`); el principal es
 * el primero de `categories` (el backend lo manda primero).
 *
 * Solo campos reales de `PartnerDetail`, cada uno si existe y tal como lo
 * muestra la página: descripción PROPIA del negocio (nunca la meta
 * description, que es un CTA nuestro), logo, dirección, coordenadas, zona de
 * cobertura y redes (`sameAs`, solo `http(s)`). Sin `telephone` ni
 * `openingHoursSpecification`: el perfil público no expone el teléfono y los
 * horarios llegan como texto armado, no estructurados. Sin `aggregateRating`
 * ni `review`: no hay reseñas reales. `memberOf` lo ata a la organización.
 */
export function localBusinessSchema({ partner, path }: { partner: PartnerDetail; path: string }) {
  const url = `${siteConfig.url}${path}`;
  const logoUrl = httpUrl(partner.logoUrl);
  const description = partner.description?.trim() ?? "";
  const sameAs = partner.links
    .map((link) => httpUrl(link.url))
    .filter((link): link is string => link !== null);

  return {
    "@type": businessTypeFor(partner.categories[0]),
    "@id": `${url}#business`,
    name: partner.name,
    url,
    mainEntityOfPage: { "@id": `${url}#webpage` },
    memberOf: { "@id": ORGANIZATION_ID },
    ...(description ? { description: trimDescription(description, 500) } : {}),
    ...(logoUrl ? { logo: logoUrl, image: logoUrl } : {}),
    ...(partner.address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: partner.address,
            addressCountry: "AR",
          },
        }
      : {}),
    ...(partner.geo
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: partner.geo.latitude,
            longitude: partner.geo.longitude,
          },
        }
      : {}),
    ...(partner.coverageZone ? { areaServed: partner.coverageZone } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

/**
 * Catálogo de precios para proveedores (`/proveedores/planes`), como
 * `OfferCatalog` de la organización. Desde el 2026-11-26 se cobra por trabajo
 * confirmado, no por mes: cada `Offer` dice su precio en pesos y para cuántos
 * trabajos vale (`referenceQuantity`: 1 en el trabajo suelto, 3 en el pack).
 * El primer trabajo, que es gratis, no es una `Offer` (no hay transacción que
 * describir).
 */
export function providerPricingOfferCatalogSchema(
  offers: readonly { name: string; description: string; priceArs: number; jobs: number }[],
) {
  return {
    "@type": "OfferCatalog",
    name: "Precios para proveedores de AutoLibre",
    itemListElement: offers.map((offer) => ({
      "@type": "Offer",
      name: offer.name,
      description: offer.description,
      price: offer.priceArs,
      priceCurrency: "ARS",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: offer.priceArs,
        priceCurrency: "ARS",
        referenceQuantity: {
          "@type": "QuantitativeValue",
          value: offer.jobs,
          unitText: "trabajo confirmado",
        },
      },
      seller: { "@id": ORGANIZATION_ID },
    })),
  };
}

/**
 * Envuelve varios nodos en un único `@graph`, que es lo que Google prefiere.
 *
 * Suma SIEMPRE el nodo `WebSite`: todo `webPageSchema` lo referencia con
 * `isPartOf`, y un `@id` que no está en el grafo de la página queda colgando.
 * Si la página ya lo pasó, no se repite.
 */
export function graph(...nodes: object[]) {
  const hasWebsite = nodes.some(
    (node) => "@id" in node && (node as { "@id"?: unknown })["@id"] === WEBSITE_ID,
  );

  return {
    "@context": "https://schema.org",
    "@graph": hasWebsite ? nodes : [...nodes, websiteSchema()],
  };
}
