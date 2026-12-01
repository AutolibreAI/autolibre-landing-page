/**
 * Hechos de producto de AutoLibre: la ÚNICA fuente de la definición, la
 * cobertura, los vehículos, el tiempo de respuesta, las funciones de la app,
 * seguros, recomendaciones y cómo se conoce a los proveedores (Fase 2 del plan SEO/GEO, `docs/seo-conversion-2026-11/PLAN.md`).
 *
 * Confirmado por el dueño del producto el 2026-11-27. De acá salen las FAQ
 * (`faq.ts`, `providers.ts`), `/sobre-nosotros`, la description de
 * `siteConfig` y las de `Organization`, `WebSite` y `SoftwareApplication`
 * (`lib/seo/schema.ts`). `public/llms.txt` es estático: si cambia algo acá,
 * se actualiza su texto a mano en la misma pasada.
 *
 * No importa `siteConfig` (que importa este archivo): sin ciclos.
 *
 * Reglas que no se rompen (ver `PRODUCT.md`):
 * - Cobertura: todo el país, nunca "solo AMBA". AMBA se expande una vez por
 *   página ("Ciudad de Buenos Aires y Gran Buenos Aires"): `coverage.answer`
 *   la expande, `coverage.sentence` no.
 * - "En el día" es la respuesta de AutoLibre, no los presupuestos de los
 *   proveedores.
 * - AutoLibre no vende seguros: deriva a Intēgrity, que vende la póliza.
 * - No se publica razón social ni CUIT (SAS en formación).
 * - Precios para proveedores (primer trabajo gratis, precio por trabajo,
 *   pack): la fuente es `providers-plans.ts`, no este archivo.
 */

/** Los vehículos que atiende AutoLibre, en el orden de siempre. */
const VEHICLES = "autos, motos, camionetas y utilitarios";

/** Expansión de AMBA: una vez por página. */
const AMBA_EXPANDED = "AMBA (Ciudad de Buenos Aires y Gran Buenos Aires)";

export const productFacts = {
  /**
   * Definición canónica, en voseo: FAQ "¿Qué es AutoLibre?" y bajada de
   * `/sobre-nosotros`. Va textual, no se reescribe en otro lado.
   */
  definition: `AutoLibre es un servicio argentino gratuito para dueños de ${VEHICLES}: contás qué necesita tu vehículo y te mandamos por WhatsApp presupuestos de talleres y otros proveedores de tu zona. También tiene una app gratis para iPhone y Android que guarda los papeles, avisa los vencimientos y registra el historial de mantenimiento.`,
  /**
   * La misma definición en tercera persona (mismos hechos, mismo orden):
   * structured data y `llms.txt`, que se citan fuera del sitio.
   */
  definitionNeutral: `AutoLibre es un servicio argentino gratuito para dueños de ${VEHICLES}: la persona cuenta qué necesita su vehículo y AutoLibre le manda por WhatsApp presupuestos de talleres y otros proveedores de su zona. También tiene una app gratis para iPhone y Android que guarda los papeles, avisa los vencimientos y registra el historial de mantenimiento.`,
  /**
   * Versión corta (≤ 160 caracteres) para `siteConfig.description`: la meta
   * description por defecto y el manifest.
   */
  metaDescription:
    "Pedí gratis por WhatsApp presupuestos de talleres de tu zona para tu auto, moto, camioneta o utilitario. Y una app gratis para papeles, vencimientos e historial.",

  /**
   * Desambiguación de la entidad (`disambiguatingDescription` del
   * `Organization`): hay homónimos que los buscadores confunden con AutoLibre
   * (auditoría SEO del 2026-12-01).
   */
  disambiguation:
    "AutoLibre es un servicio y una app argentina para dueños de vehículos; no es Autolib', el servicio de autos compartidos de París, ni AutoLibre de Uruguay.",
  /** Dónde nació AutoLibre (`foundingLocation`): la misma ciudad que cuenta `/sobre-nosotros`. */
  foundingLocation: "Buenos Aires, Argentina",

  vehicles: {
    list: VEHICLES,
    answer: `Sí. AutoLibre atiende ${VEHICLES}: podés pedir presupuestos para cualquiera de ellos y cargarlos en la app.`,
  },

  coverage: {
    /** Sin sujeto y sin expandir AMBA: subtítulos, cuando la página ya lo expandió. */
    sentence: "Funciona en todo el país. Hoy la red de proveedores es más grande en AMBA.",
    /** Con sujeto y AMBA expandido: la FAQ "¿Dónde funciona AutoLibre?". */
    answer: `AutoLibre funciona en todo el país y atiende pedidos de cualquier zona. Hoy la red de proveedores es más grande en ${AMBA_EXPANDED}.`,
    /** Rótulo corto (badges). */
    label: "En todo el país",
  },

  /** Lo responde AutoLibre, no los proveedores. */
  response: {
    answer:
      "AutoLibre atiende las 24 horas, todos los días, y siempre te responde por WhatsApp en el día. Los presupuestos dependen de cuándo responde cada proveedor.",
    short: "Te respondemos por WhatsApp en el día.",
  },

  /** Por dónde se pide. */
  channels: "desde autolibre.ai/pedido, por WhatsApp o desde la app",

  /** La app: una sola lista de funciones (FAQ, Home y `llms.txt`). */
  app: {
    /** `SoftwareApplication.description`. */
    description:
      "App gratis de AutoLibre para iPhone y Android: guarda los papeles del vehículo, avisa los vencimientos de la VTV, el seguro, el impuesto de patente, el service y la licencia, registra el historial de mantenimiento, incluye la consulta de deuda del impuesto de patente y los turnos para la VTV, orienta con un diagnóstico con IA y permite pedir presupuestos a proveedores de la zona.",
    features: [
      {
        id: "papeles",
        title: "Papeles",
        body: "Guarda cédula, título, póliza del seguro, licencia de conducir y comprobantes de service o reparación.",
      },
      {
        id: "vencimientos",
        title: "Vencimientos",
        body: "Avisa antes de que venzan la VTV, el seguro, el impuesto de patente y el service. Si cargás la licencia de conducir, manda un aviso al celular antes de que venza.",
      },
      {
        id: "patente-vtv",
        title: "Patente y VTV",
        body: "Incluye la consulta de deuda del impuesto de patente y los turnos para la VTV.",
      },
      {
        id: "historial",
        title: "Historial de mantenimiento",
        body: "Registra todo lo que se le hizo al vehículo, incluidos los services anteriores que cargues a mano.",
      },
      {
        id: "diagnostico",
        title: "Diagnóstico con IA",
        body: "La IA orienta sobre qué le puede pasar al vehículo a partir de los síntomas; con un adaptador OBD2 Bluetooth suma la lectura de los códigos de falla del motor. El diagnóstico final siempre lo confirma un mecánico.",
      },
      {
        id: "pedidos",
        title: "Pedidos a proveedores",
        body: "Desde la app pedís presupuestos a talleres y proveedores de tu zona y los comparás.",
      },
      {
        id: "varios-vehiculos",
        title: "Varios vehículos",
        body: "Una sola cuenta admite varios vehículos.",
      },
    ],
  },

  /** Adaptador OBD2: el precio no se confunde con nada que cobre AutoLibre. */
  obd2: {
    price: "Un adaptador OBD2 Bluetooth cuesta desde $10.000.",
  },

  insurance: {
    answer:
      "No. AutoLibre no vende seguros: si necesitás uno, te deriva a una aseguradora con la que trabaja. Hoy su aliada de seguros es Intēgrity, que es quien te vende la póliza.",
    neutral:
      "AutoLibre no vende seguros: deriva a las personas a aseguradoras con las que trabaja. Hoy su aliada de seguros es Intēgrity, que es quien vende la póliza.",
  },

  /**
   * Las dos formas en que AutoLibre recomienda proveedores (2026-11-27): el
   * algoritmo de reglas fijas de los presupuestos y la app, que muestra
   * proveedores según lo que se necesita (2026-12-01: no se dice que una IA
   * recomienda). Pagar (el precio por trabajo o el pack) no cambia el lugar de un
   * negocio (confirmado por el dueño el 2026-11-27).
   */
  recommendations: {
    answer:
      "De dos formas. Para los presupuestos que te mandamos, un algoritmo de reglas fijas elige a los proveedores teniendo en cuenta la distancia, los rubros y especialidades de cada negocio, sus precios, sus horarios y disponibilidad, y la puntuación de los usuarios. Además, la app te muestra proveedores según lo que necesitás. Lo que un negocio le paga a AutoLibre no cambia su lugar en las recomendaciones.",
    noPaidRanking: "Lo que un negocio le paga a AutoLibre no cambia su lugar en las recomendaciones.",
  },

  /**
   * Por qué es gratis para quien tiene un vehículo. Los montos y las
   * condiciones para proveedores viven SOLO en `providers-plans.ts`.
   */
  whyFree:
    "Porque AutoLibre le cobra al proveedor, no a vos. Pedir presupuestos y usar la app es gratis: solo le pagás al taller o proveedor por el trabajo, si decidís hacerlo. AutoLibre le cobra al negocio un precio fijo por cada trabajo que le acerca (el primero es gratis), no un porcentaje, y ese costo no se te suma al precio.",

  /** Cómo se conoce a los proveedores. No es una verificación. */
  vetting: {
    answer:
      "El equipo de AutoLibre habla con cada negocio de la red por WhatsApp y por teléfono, y cuando puede visita el taller y conoce al dueño.",
  },

} as const;
