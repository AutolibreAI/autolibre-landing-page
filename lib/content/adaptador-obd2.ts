import { productFacts } from "@/lib/content/product-facts";

/** Hasta el 2026-12-28 era `/adaptador-obd2` (redirect 301 en `next.config.ts`). */
export const ADAPTADOR_OBD2_PATH = "/obd2";

/** "1 auto" / "3 autos". */
const cars = (count: number) => (count === 1 ? "1 auto" : `${count} autos`);

const list = new Intl.ListFormat("es-AR", { type: "conjunction" });

/**
 * Textos del buscador (isla client). Decisiones de producto del 2026-12-22
 * (AUT-97): se publica desde UN auto probado, siempre con la cantidad a la
 * vista. Desde el 2026-12-23 el buscador ofrece solo autos en los que ya
 * funcionó; de los demás se dice que no están confirmados.
 */
export const compatibilityCheckerContent = {
  formLabel: "Buscá tu auto",
  brand: { label: "Marca", placeholder: "Elegí la marca" },
  model: { label: "Modelo", placeholder: "Elegí el modelo" },
  year: { label: "Año", placeholder: "Elegí el año" },
  idle: {
    title: "Elegí tu auto y te decimos acá",
    body: (count: number) =>
      `El adaptador ya leyó datos en ${count === 1 ? "1 versión de auto" : `${count} versiones de autos`}. Buscá la tuya por marca, modelo y año.`,
    missing:
      "Si tu auto no aparece, todavía no lo confirmamos. Puede funcionar si tiene puerto OBD2: escribinos y te ayudamos a averiguarlo.",
  },
  connected: {
    title: (car: string) => `Sí, ya funcionó en un ${car}`,
    body: (count: number) => `Lo probamos en ${cars(count)} de ese modelo y año, y la app leyó sus datos.`,
    trims: (trims: readonly string[]) => `Versiones probadas: ${list.format(trims)}.`,
  },
  downloadCta: "Descargar la app",
  whatsappCta: "Consultar por WhatsApp",
  whatsappText: (car: string | null) =>
    `¡Hola! Quiero saber si el adaptador OBD2 funciona con mi ${car ?? "auto"}.`,
} as const;

export const adaptadorObd2Content = {
  meta: {
    title: "Adaptador OBD2: ¿funciona con tu auto?",
    description:
      "Buscá tu auto por marca, modelo y año y mirá si ya probamos el adaptador OBD2 con la app de AutoLibre. Qué lee, cómo se conecta y cuánto cuesta.",
    breadcrumb: "Adaptador OBD2",
    homeBreadcrumb: "Inicio",
  },
  breadcrumbsLabel: "Migas de pan",
  hero: {
    title: "¿El adaptador OBD2 funciona con tu auto?",
    lead: "El adaptador OBD2 se enchufa en tu auto y le pasa a la app de AutoLibre los códigos de falla del motor. Fijate si ya lo probamos en uno como el tuyo.",
  },
  /** Panel derecho cuando no hay datos de compatibilidad (backend caído). */
  unavailable: {
    title: "Decinos qué auto tenés",
    body: "Mandanos marca, modelo y año por WhatsApp y te confirmamos si el adaptador funciona con el tuyo.",
  },
  about: {
    title: "Qué hace el adaptador OBD2",
    lead: "El adaptador OBD2 es un dispositivo chico que lee la computadora del motor y manda los datos al celular por Bluetooth, sin cables.",
    facts: [
      {
        id: "lee",
        term: "Qué lee",
        detail:
          "Los códigos de falla del motor (DTC), desde problemas de emisiones y sensores hasta fallas del motor. La app traduce cada código a lenguaje claro y te indica la urgencia.",
      },
      {
        id: "limite",
        term: "Qué no reemplaza",
        detail:
          "Al mecánico: la app te orienta, pero el diagnóstico final siempre lo confirma un mecánico.",
      },
      {
        id: "cual",
        term: "Cuál necesitás",
        detail:
          'Uno Bluetooth Low Energy (BLE), que funciona con iPhone y con Android. Fijate que diga "BLE" o "Bluetooth 4.0" en la descripción.',
      },
      {
        id: "precio",
        term: "Cuánto cuesta",
        detail: `${productFacts.obd2.price} Es opcional y se compra aparte: la app de AutoLibre es gratis.`,
      },
    ],
    buyCta: "Preguntar cuál comprar",
    buyText: "¡Hola! Quiero comprar un adaptador OBD2. ¿Cuál me recomiendan?",
  },
  steps: {
    title: "Cómo se conecta",
    items: [
      {
        number: "1",
        title: "Enchufalo en el auto",
        body: "El puerto OBD2 está generalmente debajo del volante.",
      },
      {
        number: "2",
        title: "Abrí la app",
        body: "Descargá AutoLibre, creá tu cuenta y cargá la patente de tu auto.",
      },
      {
        number: "3",
        title: "Conectalo por Bluetooth",
        body: "La app lee el auto y te explica lo que encuentra. Para leerlo no hace falta señal.",
      },
    ],
  },
  tested: {
    title: "Autos en los que ya funcionó",
    lead: "Esta lista sale de conexiones reales hechas con la app de AutoLibre. Si tu auto no está, todavía no lo confirmamos: no quiere decir que no funcione.",
    count: cars,
  },
  faq: {
    title: "Preguntas sobre el adaptador",
    /** `id` de `faqCategories`: mismas respuestas que `/preguntas-frecuentes`. */
    ids: [
      "faq-que-es-obd",
      "faq-adaptador-obligatorio",
      "faq-ios-android",
      "faq-sin-senal",
      "faq-diagnostica-sola",
    ],
  },
} as const;
