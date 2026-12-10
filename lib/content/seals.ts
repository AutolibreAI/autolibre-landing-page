import { AUTODIAGNOSTICO_SEAL_SLUG } from "@/lib/proveedores/seals";

/**
 * Copy de los sellos de los negocios: cómo se ve cada uno (perfil, tarjeta
 * del directorio, "Mi negocio"), el código del folleto en el alta y el canje
 * desde "Mi negocio".
 *
 * Qué es un sello (para no prometer de más): lo otorga un socio de AutoLibre
 * y dice un hecho verificable del negocio. «Equipado por Autodiagnóstico» =
 * el taller compró un escáner de Autodiagnóstico (el código de un solo uso
 * viene con la compra). No es una certificación de AutoLibre sobre la
 * calidad del trabajo.
 */

export type SealVisual = {
  /** Texto de la píldora (lo que dice el sello impreso). */
  readonly label: string;
  /** Logo del socio, cuadrado, en `public/`. */
  readonly logo: { readonly src: string; readonly width: number; readonly height: number } | null;
  /** Una línea para "Mi negocio": qué significa tenerlo. */
  readonly description: string;
};

/**
 * Registro slug ⇒ visual. Un sello que no está acá (uno nuevo del backend:
 * GPS Taller, Sancor…) se muestra igual con su `name` y el ícono genérico,
 * hasta que se sume su logo.
 */
export const SEAL_VISUALS: Readonly<Record<string, SealVisual>> = {
  [AUTODIAGNOSTICO_SEAL_SLUG]: {
    label: "Equipado por Autodiagnóstico",
    logo: { src: "/seals/autodiagnostico.png", width: 96, height: 96 },
    description: "El taller trabaja con un escáner de diagnóstico de Autodiagnóstico.",
  },
};

export const sealsContent = {
  /** Nombre accesible de la lista de sellos (perfil y tarjeta). */
  listLabel: "Sellos del negocio",
  /** El logo del socio es decorativo: el texto de la píldora ya dice el sello. */
  fallbackDescription: "Sello otorgado por un socio de AutoLibre.",

  /** El código del folleto en el alta (`/proveedores/registro`). */
  registro: {
    /** Banda de la landing cuando el QR trajo un código. */
    banner: {
      title: "Tu código de Autodiagnóstico ya está cargado",
      codeLabel: "Código",
      body: "Registrá tu negocio y el sello «Equipado por Autodiagnóstico» se suma a tu perfil cuando aprobemos tu taller. No tenés que escribir nada.",
    },
    /** El campo dentro del formulario (último paso). */
    field: {
      /** Disclosure discreto para quien llegó sin QR. */
      toggle: "¿Tenés un código de Autodiagnóstico?",
      label: "Código de Autodiagnóstico",
      placeholder: "ADX-XXXX-XXXX",
      hint: "Viene impreso en el folleto de tu escáner. Si no lo tenés a mano, lo podés cargar después desde Mi negocio.",
      appliedTitle: "Código de Autodiagnóstico aplicado",
      appliedBody: "El sello se suma a tu perfil cuando aprobemos tu taller.",
      change: "Cambiar código",
      remove: "Quitar código",
      tooLong: "Ese código es demasiado largo. Revisalo en el folleto (es algo como ADX-7KQ4-M9P2).",
    },
    /** Resultado del alta. */
    result: {
      appliedTitle: "Código de Autodiagnóstico aplicado",
      appliedBody: (code: string) =>
        `Guardamos el código ${code}. El sello «Equipado por Autodiagnóstico» se activa en tu perfil cuando el equipo apruebe tu taller.`,
      notAppliedTitle: "No pudimos aplicar el código",
      notAppliedBody:
        "Tu registro se envió igual. Cuando aprobemos tu taller, podés canjear el código desde Mi negocio, en la sección Sellos.",
    },
    /** La cuenta ya tiene un negocio (o una solicitud en revisión) y trae un código. */
    later: {
      existingTitle: "¿Venís por el código de Autodiagnóstico?",
      existingBody: (code: string) => `Canjeá el código ${code} desde Mi negocio y el sello se suma a tu perfil.`,
      existingCta: "Canjear en Mi negocio",
      pendingTitle: "Guardá tu código de Autodiagnóstico",
      pendingBody: (code: string) =>
        `Tu solicitud ya estaba enviada, así que el código ${code} no se sumó a ella. Cuando aprobemos tu taller, canjealo desde Mi negocio, en la sección Sellos.`,
    },
  },

  /** Tarjeta "Sellos" de "Mi negocio" (`/cuenta`). */
  account: {
    title: "Sellos",
    body: "Los sellos aparecen en tu perfil y en el directorio. Los otorgan socios de AutoLibre.",
    empty: "Todavía no tenés sellos.",
    loading: "Cargando tus sellos…",
    form: {
      label: "Código del sello",
      placeholder: "ADX-XXXX-XXXX",
      hint: "Lo encontrás impreso en el folleto, por ejemplo el de tu escáner de Autodiagnóstico.",
      prefilledHint: "Lo trajimos del folleto que escaneaste.",
      submit: "Canjear código",
      submitting: "Canjeando…",
    },
    success: (sealName: string) => `¡Listo! Tu negocio ya tiene el sello «${sealName}».`,
    alreadyHad: (sealName: string) => `Tu negocio ya tenía el sello «${sealName}». El código no se usó: sigue disponible.`,
    errors: {
      empty: "Escribí el código del folleto.",
      invalid: "Ese código no es válido o ya fue usado.",
      forbidden: "Tu cuenta no figura como responsable activo de este negocio, así que no puede canjear códigos para él. Si creés que es un error, escribinos por WhatsApp.",
      unauthenticated: "Tu sesión venció. Volvé a entrar y probá de nuevo.",
      unknown: "No pudimos canjear el código. Revisá tu conexión y probá de nuevo.",
    },
  },
} as const;
