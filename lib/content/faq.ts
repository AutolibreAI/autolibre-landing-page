import type { FaqCategory, FaqItem } from "@/lib/content/types";
import { productFacts } from "@/lib/content/product-facts";
import { siteConfig } from "@/lib/seo/config";

/** Página con todas las preguntas frecuentes. */
export const FAQ_PATH = "/preguntas-frecuentes";

/**
 * Pregunta del pedido. `link` convierte un tramo de la respuesta en link
 * interno (`FaqAccordion`); el texto completo sigue en `answer`, que es lo
 * que va al `FAQPage`.
 */
export type PedidoFaqItem = FaqItem & {
  readonly link?: { readonly text: string; readonly href: string };
};

/**
 * Preguntas del pedido de presupuestos: la ÚNICA fuente para el Home
 * (`homeContent.faq.items`), `/pedido` y el grupo "Tu pedido" de
 * `/preguntas-frecuentes`. Cada pregunta y cada respuesta nombran el sujeto
 * y se entienden solas (un LLM las cita sueltas). Los hechos salen de
 * `productFacts`.
 */
export const pedidoFaqItems = [
  {
    id: "home-faq-costo",
    question: "¿Cuánto cuesta pedir presupuestos en AutoLibre?",
    answer:
      "Pedir presupuestos en AutoLibre es gratis. Solo le pagás al taller o proveedor que elijas, si decidís hacer el trabajo.",
  },
  {
    id: "pedido-faq-gratis",
    question: "¿Por qué AutoLibre es gratis?",
    answer: productFacts.whyFree,
  },
  {
    id: "home-faq-llamadas",
    question: "¿Me van a llamar los proveedores si hago un pedido en AutoLibre?",
    answer:
      "No. Hasta que elijas un proveedor, hablás solo con AutoLibre por WhatsApp: a los proveedores les pasamos los datos de tu vehículo y lo que necesita, no tu contacto. Cuando elegís uno, le escribís vos.",
  },
  {
    id: "home-faq-app",
    question: "¿Tengo que bajar la app para pedir presupuestos en AutoLibre?",
    answer: `No. Podés hacer tu pedido ${productFacts.channels}. La app es gratis y además guarda los papeles, avisa los vencimientos y registra el historial de tu vehículo.`,
    link: { text: "La app es gratis", href: "/descarga" },
  },
  {
    id: "home-faq-datos",
    question: "¿Qué datos necesita AutoLibre para un pedido?",
    answer:
      "Para un pedido, AutoLibre necesita saber qué le pasa a tu vehículo, tu zona, tu WhatsApp y la patente: con ella ya sabemos marca, modelo y año, y te respondemos más rápido.",
  },
  {
    id: "home-faq-zona",
    question: "¿Dónde funciona AutoLibre?",
    answer: productFacts.coverage.answer,
  },
  {
    id: "pedido-faq-respuesta",
    question: "¿Cuándo me responde AutoLibre?",
    answer: productFacts.response.answer,
  },
  {
    id: "pedido-faq-vehiculos",
    question: "¿AutoLibre atiende motos, camionetas y utilitarios?",
    answer: productFacts.vehicles.answer,
  },
] as const satisfies readonly PedidoFaqItem[];

type PedidoFaqId = (typeof pedidoFaqItems)[number]["id"];

/** Preguntas del pedido por `id`, en el orden pedido. */
export function pickPedidoFaqItems(ids: readonly PedidoFaqId[]): readonly PedidoFaqItem[] {
  return ids.map((id) => {
    const item = pedidoFaqItems.find((candidate) => candidate.id === id);
    if (!item) throw new Error(`[faq] no existe la pregunta del pedido "${id}"`);
    return item;
  });
}

/**
 * FAQ de la app agrupada por categoría. Es la fuente de las preguntas que se
 * ven Y del schema `FAQPage`: `/preguntas-frecuentes` las muestra todas (un
 * `h2` por categoría) y el Home elige unas pocas por `id`
 * (`homeContent.faq.appGroups`). Una sola fuente = imposible que el
 * structured data se desincronice de lo que ve el usuario.
 *
 * Los hechos de producto (definición, cobertura, seguros, recomendaciones,
 * funciones de la app) salen de `productFacts`: no se escriben dos veces.
 * El adaptador OBD2 tiene su propia categoría para que "Diagnóstico" no
 * quede con 13 preguntas.
 */
export const faqCategories: readonly FaqCategory[] = [
  {
    id: "empezar",
    name: "Empezar",
    items: [
      {
        id: "faq-que-es",
        question: "¿Qué es AutoLibre?",
        answer: productFacts.definition,
      },
      {
        id: "faq-como-empiezo",
        question: "¿Cómo empiezo a usar la app de AutoLibre?",
        answer:
          "Descargá la app de AutoLibre desde la App Store o Google Play y creá tu cuenta. Al entrar, cargás la patente y tu vehículo queda cargado con sus datos.",
      },
      {
        id: "faq-cuando-usar",
        question: "¿Dónde descargo la app de AutoLibre?",
        answer:
          "La app de AutoLibre ya está disponible y es gratis. La bajás desde la App Store si tenés iPhone, o desde Google Play si tenés Android.",
      },
      {
        id: "faq-costo",
        question: "¿Tiene costo usar la app de AutoLibre?",
        answer:
          "No. Usar la app de AutoLibre para guardar los papeles, recibir los avisos de vencimientos y llevar el historial es gratis. El adaptador OBD2 para el diagnóstico es opcional y se compra aparte.",
      },
      {
        id: "faq-varios-autos",
        question: "¿Puedo cargar más de un vehículo en AutoLibre?",
        answer:
          "Sí. En la misma cuenta de AutoLibre podés sumar todos los vehículos que quieras, sean tuyos o de tu familia.",
      },
      {
        id: "faq-tipo-usuario",
        question: "¿Para qué tipo de usuario está pensado AutoLibre?",
        answer:
          "Para dos perfiles principales: el dueño de un vehículo que alguna vez no supo qué le pasaba, cuánto salía arreglarlo o dónde llevarlo, y quien gestiona una pequeña flota familiar o de una empresa y necesita controlar los vencimientos y el estado de varios vehículos.",
      },
      {
        id: "faq-soporte",
        question: "¿AutoLibre tiene soporte si tengo un problema?",
        answer: `Sí. Escribinos por WhatsApp al ${siteConfig.contact.phone}, a ${siteConfig.contact.email} o desde el formulario de autolibre.ai/support.`,
      },
    ],
  },
  {
    id: "diagnostico",
    name: "Diagnóstico",
    items: [
      {
        id: "faq-diagnostica-sola",
        question: "¿La app de AutoLibre diagnostica fallas por su cuenta?",
        answer:
          "No. La IA de AutoLibre te orienta sobre qué puede estar pasando según lo que le contás, pero el diagnóstico final siempre lo confirma un mecánico.",
      },
      {
        id: "faq-adaptador-obligatorio",
        question: "¿Necesito el adaptador OBD2 para usar el diagnóstico?",
        answer:
          "No es obligatorio. Podés contarle los síntomas a la IA igual. El adaptador OBD2 suma la lectura del motor para un panorama más completo.",
      },
      {
        id: "faq-diferencia",
        question: "¿En qué se diferencia AutoLibre de otras apps de diagnóstico?",
        answer:
          "AutoLibre junta en una sola app el diagnóstico por síntomas, sin ningún dispositivo; la lectura de códigos de falla con un adaptador OBD2, explicada en lenguaje claro; y los papeles y vencimientos del vehículo, con avisos automáticos. Además, desde la app pedís presupuestos a proveedores de tu zona.",
      },
      {
        id: "faq-tipo-fallas",
        question: "¿Qué tipo de fallas puede detectar la app de AutoLibre?",
        answer:
          "Con un adaptador OBD2, la app lee los códigos de falla del motor (DTC), desde problemas de emisiones y sensores hasta fallas del motor. Cada código se traduce a lenguaje claro con una indicación de urgencia.",
      },
      {
        id: "faq-reparaciones-costosas",
        question: "¿AutoLibre me ayuda a evitar reparaciones costosas?",
        answer:
          "Puede ayudarte. AutoLibre está pensado para el mantenimiento preventivo: te avisa cuándo toca el service y los vencimientos, y la IA te orienta sobre síntomas y códigos de falla para que consultes a un mecánico antes de que el problema crezca.",
      },
      {
        id: "faq-sin-senal",
        question: "¿La app de AutoLibre funciona sin señal en la ruta?",
        answer:
          "Sí. La conexión entre el adaptador OBD2 y el celular es por Bluetooth y no necesita internet: los datos se ven en tiempo real aunque no haya señal. Las funciones de IA y los reportes se sincronizan solos cuando vuelve la conexión.",
      },
    ],
  },
  {
    id: "adaptador",
    name: "Adaptador OBD2",
    items: [
      {
        id: "faq-que-es-obd",
        question: "¿Qué es el puerto OBD2?",
        answer:
          "El puerto OBD2 es el conector de diagnóstico estándar que trae la mayoría de los autos, generalmente debajo del volante. Se creó para estandarizar el diagnóstico de fallas y el control de las emisiones contaminantes. AutoLibre te da esa información en lenguaje claro, para que seas vos quien toma las decisiones sobre tu vehículo.",
      },
      {
        id: "faq-que-adaptador",
        question: "¿Qué adaptador OBD2 necesito y dónde lo consigo?",
        answer: `Necesitás un adaptador OBD2 Bluetooth. ${productFacts.obd2.price} Escribinos por WhatsApp y te decimos dónde comprarlo.`,
      },
      {
        id: "faq-que-escaner",
        question: "¿Qué adaptador OBD2 recomienda AutoLibre?",
        answer:
          'Uno Bluetooth Low Energy (BLE): con esos la conexión es estable en iPhone y en Android. Hay adaptadores que no funcionan con iPhone, así que antes de comprarlo asegurate de que diga "BLE" o "Bluetooth 4.0" en la descripción. Escribinos por WhatsApp y te decimos cuál comprar.',
      },
      {
        id: "faq-autos-compatibles",
        question: "¿Qué autos son compatibles con el adaptador OBD2?",
        answer: `La mayoría de los autos con conector de diagnóstico debajo del volante. En autolibre.ai/adaptador-obd2 podés buscar el tuyo por marca, modelo y año y ver si ya lo probamos. Si no aparece, escribinos por WhatsApp o a ${siteConfig.contact.email}.`,
      },
      {
        id: "faq-cualquier-auto",
        question: "¿AutoLibre funciona con cualquier vehículo?",
        answer: `Sí. La app de AutoLibre funciona con ${productFacts.vehicles.list}. Lo único que depende del modelo es el diagnóstico con adaptador OBD2: necesita un auto con conector de diagnóstico, que tiene la gran mayoría. Si tenés dudas sobre el tuyo, escribinos por WhatsApp con marca, modelo y año.`,
      },
      {
        id: "faq-como-conecta",
        question: "¿Cómo se conecta la app de AutoLibre con mi auto?",
        answer:
          "Con un adaptador OBD2: un dispositivo chico que enchufás en el puerto de diagnóstico del auto, generalmente debajo del volante. La app de AutoLibre se comunica con él por Bluetooth, sin cables.",
      },
      {
        id: "faq-ios-android",
        question: "¿El adaptador OBD2 funciona con iPhone y Android?",
        answer:
          'Sí, si usa Bluetooth Low Energy (BLE): con esos adaptadores la conexión es estable en iPhone y en Android. Para iPhone, antes de comprarlo fijate que diga "BLE" o "Bluetooth 4.0" en la descripción.',
      },
    ],
  },
  {
    id: "talleres",
    name: "Talleres y servicios",
    items: [
      {
        id: "faq-pedir-servicio",
        question: "¿Cómo pido un servicio para mi vehículo en AutoLibre?",
        answer: `Podés pedirlo ${productFacts.channels}: contás qué necesita tu vehículo y te mandamos presupuestos de proveedores de tu zona, que reciben el pedido con los datos del vehículo ya cargados.`,
      },
      {
        id: "faq-zonas",
        question: "¿En qué zonas hay talleres disponibles?",
        answer: productFacts.coverage.answer,
      },
      {
        id: "faq-elegir-taller",
        question: "¿Puedo elegir con qué taller trabajar?",
        answer:
          "Sí. Vos elegís entre los presupuestos que te mandamos: nada se confirma sin que lo decidas.",
      },
      {
        id: "faq-recomendaciones",
        question: "¿Cómo elige AutoLibre qué proveedores recomendar?",
        answer: productFacts.recommendations.answer,
      },
      {
        id: "faq-conocen-proveedores",
        question: "¿Cómo conoce AutoLibre a los proveedores de su red?",
        answer: productFacts.vetting.answer,
      },
      {
        id: "faq-seguros",
        question: "¿AutoLibre vende seguros?",
        answer: productFacts.insurance.answer,
      },
    ],
  },
  {
    id: "historial",
    name: "Historial y documentación",
    items: [
      {
        id: "faq-documentos",
        question: "¿Qué documentos puedo guardar en AutoLibre?",
        answer:
          "Cédula, título, póliza del seguro, licencia de conducir y cualquier comprobante de service o reparación.",
      },
      {
        id: "faq-servicios-previos",
        question: "¿Qué pasa con los services que hice antes de usar AutoLibre?",
        answer:
          "Los podés cargar vos con fecha, taller y comprobante, para tener el historial de mantenimiento completo.",
      },
      {
        id: "faq-tramites",
        question: "¿Qué trámites puedo gestionar desde la app de AutoLibre?",
        answer:
          "La app de AutoLibre te avisa antes de que venzan la VTV, el seguro, el impuesto de patente y el service, y si cargás tu licencia de conducir, te avisa antes de que venza. También incluye la consulta de deuda del impuesto de patente y los turnos para la VTV.",
      },
      {
        id: "faq-vender-auto",
        question: "¿El historial de AutoLibre sirve para vender el auto?",
        answer:
          "Sí. Un historial de mantenimiento ordenado y con comprobantes es un buen respaldo a la hora de vender.",
      },
    ],
  },
];

/** Todas las preguntas aplanadas — lo que consume el schema `FAQPage`. */
export const allFaqItems: readonly FaqItem[] = faqCategories.flatMap(
  (category) => category.items,
);

/**
 * Preguntas de la app por `id`, en el orden pedido. Un `id` que no existe
 * rompe la página en desarrollo: mejor eso que una pregunta que desaparece
 * en silencio del HTML (y del `FAQPage`).
 */
export function pickFaqItems(ids: readonly string[]): readonly FaqItem[] {
  return ids.map((id) => {
    const item = allFaqItems.find((candidate) => candidate.id === id);
    if (!item) throw new Error(`[faq] no existe la pregunta "${id}"`);
    return item;
  });
}

/**
 * Copy compartido de la FAQ (Home y `/preguntas-frecuentes`) y de su página.
 * Las preguntas del pedido viven en `pedidoFaqItems`.
 */
export const faqContent = {
  /** Primer grupo, en el Home y en la página: las preguntas del pedido. */
  pedidoGroup: { id: "tu-pedido", name: "Tu pedido" },
  /**
   * Preguntas de la app que repiten una del pedido ("¿Dónde funciona?"): en
   * la página no se muestran dos veces.
   */
  duplicateIds: ["faq-zonas"],

  /** Tarjeta "¿Seguís con dudas?" (columna izquierda; en celular, al final). */
  contactCard: {
    title: "¿Seguís con dudas?",
    body: "Escribinos por WhatsApp y te ayudamos. Si ya sabés qué necesitás, pedí presupuestos a proveedores de tu zona.",
    whatsapp: "Escribinos por WhatsApp",
    /** Link a `/pedido`: la etiqueta única del sitio (`siteContent.nav.quoteLink`). */
    pedido: "Hacé tu pedido",
  },

  page: {
    meta: {
      title: "Preguntas frecuentes",
      description:
        "Respuestas sobre AutoLibre: cómo pedir presupuestos a proveedores de tu zona, la app, el diagnóstico con IA, el adaptador OBD2 y la documentación del auto.",
      breadcrumb: "Preguntas frecuentes",
      homeBreadcrumb: "Inicio",
    },
    title: "Preguntas frecuentes",
    lead: "Todo lo que nos preguntan sobre el pedido de presupuestos, la app, el diagnóstico, el adaptador OBD2, los proveedores, los seguros y la documentación del vehículo.",
    /** Rótulo del índice de categorías (`<nav>`). */
    indexLabel: "Categorías",
  },
} as const;
