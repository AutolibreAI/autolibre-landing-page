/**
 * Copy del blog: listado, páginas de categoría y nota. Los componentes de
 * `components/blog/*` no traen strings propios: todo sale de acá.
 */
export const blogContent = {
  index: {
    /** `<title>`: nombra los temas reales de las categorías del blog. */
    title: "Blog: guías de trámites, VTV, seguros y GNC",
    /** Eyebrow: un `<p>`, no un heading. */
    eyebrow: "Blog de AutoLibre",
    heading: "Guías claras para tener tu auto en regla.",
    /** Bajada visible del listado. */
    description:
      "Vencimientos, papeles, mantenimiento y diagnóstico, explicados sin vueltas por el equipo de AutoLibre.",
    /** Meta description (y la del JSON-LD): la bajada con el titular, en 120-160. */
    metaDescription:
      "Guías claras para tener tu auto en regla: vencimientos, papeles, mantenimiento y diagnóstico, explicados sin vueltas por el equipo de AutoLibre.",
  },

  /**
   * Sufijo de `?page=N` (N > 1) en title y description del listado y de cada
   * categoría: cada página es su propia URL canónica.
   */
  pageSuffix: (page: number) => (page > 1 ? ` — Página ${page}` : ""),

  category: {
    /** "Guías de Mantenimiento". */
    heading: (name: string) => `Guías de ${name}`,
    /**
     * Meta description y bajada de la página de una categoría, cuando la
     * categoría no trae `description` propia desde Hygraph.
     */
    description: (name: string) =>
      `Todas las guías de ${name.toLowerCase()} del blog de AutoLibre, explicadas sin vueltas y con respuestas concretas.`,
    /** `h2` de la sección con el texto pilar de la categoría. */
    pillarHeading: (name: string) => `Guía completa de ${name}`,
  },

  search: {
    label: "Buscar en el blog",
    placeholder: "Ej.: VTV, cambio de aceite, cédula",
  },

  chips: {
    label: "Temas del blog",
    all: "Todas",
  },

  featured: {
    /** Heading solo para lectores de pantalla: la sección necesita uno. */
    srHeading: "Nota destacada",
    badge: "Guía esencial",
  },

  latest: {
    heading: "Últimas notas",
    seeAll: "Ver todas",
  },

  grid: {
    heading: "Guías por tema",
    /** Heading de la grilla dentro de una categoría (el `h1` ya nombra el tema). */
    headingInCategory: "Todas las guías",
    subtitle: "Cada guía responde una pregunta concreta sobre tu auto.",
    results: (q: string) => (q ? `Resultados para "${q}"` : "Resultados"),
    emptyFiltered: "No encontramos notas con ese filtro.",
    emptyAll: "Todavía no publicamos notas. Volvé pronto.",
    clearFilters: "Ver todas las notas",
  },

  pagination: {
    label: "Paginación",
    previous: "Anterior",
    next: "Siguiente",
  },

  breadcrumb: {
    label: "Migas de pan",
    home: "Inicio",
    blog: "Blog",
  },

  article: {
    byline: (author: string) => `Por ${author}`,
    published: (date: string) => `Publicado el ${date}`,
    updated: (date: string) => `Actualizado el ${date}`,
    /** Última revisión de los datos contra la fuente de verdad (`reviewedAt`). */
    reviewed: (date: string) => `Revisado el ${date}`,
    /**
     * Texto del `h2` que abre las preguntas frecuentes de una nota: sus `h3`
     * salen como `FAQPage` en el JSON-LD (ver `lib/blog/faq.ts`). Tiene que
     * coincidir con el `FAQ_HEADING` del pipeline (`scripts/blog/lib/rules.ts`).
     */
    faqHeading: "Preguntas frecuentes",
    readingTime: (minutes: number) => `${minutes} min de lectura`,
    tocTitle: "En esta nota",
    tocCount: (count: number) => `${count} ${count === 1 ? "sección" : "secciones"}`,
    sameTopic: "Del mismo tema",
    related: "Seguí leyendo",
    /** Nombre accesible de la lista de tags de la nota. */
    tags: "Temas de esta nota",
  },

  /** Panel de descarga al final del listado, de las categorías y de cada nota. */
  appCta: {
    /** Eyebrow: un `<p>`, no un heading. */
    label: "Descargá AutoLibre",
    title: "Tus papeles y vencimientos, en el teléfono.",
    text: "AutoLibre te avisa antes de que venzan la VTV, el seguro y el service. Gratis, para iPhone y Android.",
  },

  /**
   * Llamado a `/pedido` dentro de cada nota, antes de las preguntas
   * frecuentes (o al final del cuerpo si no hay). El título cambia por
   * categoría cuando hay un caso claro; si no, el genérico. Vocabulario del
   * sitio: "Pedí presupuestos" (DECISIONES 27-11).
   */
  quoteCallout: {
    title: "¿Tu auto necesita un arreglo? Pedí presupuestos.",
    titleByCategory: {
      seguros: "¿Chocaste o te chocaron? Pedí presupuestos para el arreglo.",
    } as Readonly<Record<string, string>>,
    text: "Contanos qué le pasa y te mandamos presupuestos de proveedores de tu zona. Te respondemos en el día, gratis y sin compromiso.",
    cta: "Hacé tu pedido",
  },

  /** Feed RSS del blog (`/blog/rss.xml`). */
  feed: {
    title: "Blog de AutoLibre",
    description:
      "Guías claras para tener tu auto en regla: vencimientos, papeles, mantenimiento y diagnóstico.",
  },

  /** Barra fija inferior en celular (listado, categorías y nota). */
  mobileBar: {
    /** Nombre del landmark. */
    label: "Descargar la app",
    cta: "Descargar la app gratis",
    href: "/descarga",
  },
} as const;
