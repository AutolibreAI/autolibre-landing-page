import { NextRequest, NextResponse } from "next/server";
import { submitPartnerApplication } from "@/lib/autolibre-api";
import { whatsappErrorMessage } from "@/lib/content/presupuesto";
import { providersContent } from "@/lib/content/providers";
import { parseArWhatsapp } from "@/lib/phone";
import { forwardableAuthorization } from "@/lib/proveedores/application-auth";
import {
  PROVIDER_LOGO_MAX_BYTES,
  findTooLongProviderText,
  isValidProviderEmail,
  validBrandSelection,
  parseProviderProfileFields,
} from "@/lib/proveedores/registration";
import { sendableSealCode, sendableUtm } from "@/lib/proveedores/seals";

/**
 * Alta de un taller que quiere ser partner.
 *
 * ── Esto ya no escribe en el Google Sheet ───────────────────────────────────
 *
 * Antes cargaba la fila directo en la planilla. El cambio al backend no fue
 * solo prolijidad: la version anterior tenia tres problemas concretos.
 *
 *   1. Buscaba la primera fila libre y DESPUES escribia, sin lock. Dos talleres
 *      anotandose a la vez escribian en la misma fila y el segundo pisaba al
 *      primero — sin error, sin sintoma, sin forma de enterarse.
 *   2. Todo lo que no tenia columna propia —tipos de vehiculo, como nos
 *      conocio, el servicio "otro"— se concatenaba en la celda "Notas" y
 *      dejaba de ser un dato consultable.
 *   3. Los servicios viajaban con los labels de ESTE formulario en vez del
 *      vocabulario del catalogo. El mapa que traducia existia y nunca se
 *      aplicaba, asi que el taller terminaba sin ninguna categoria e invisible
 *      en la app aunque estuviera aprobado.
 *
 * Los tres desaparecen del lado del backend: la unicidad la garantiza un indice
 * de Postgres, cada campo tiene su columna, y la traduccion al catalogo pasa a
 * ser un paso explicito de la aprobacion.
 *
 * ── Alta con dueño (spec 212, US3) ──────────────────────────────────────────
 *
 * El formulario (`/proveedores/registro`) exige sesión y manda
 * `Authorization: Bearer <token de Clerk>`. Esta ruta NO lo valida (no hay SDK
 * de Clerk en el server): lo reenvía tal cual al backend, que deja esa cuenta
 * como dueña del taller cuando aprueba la solicitud. Si el backend responde
 * 401, sale de acá como 401 con `kind: "unauthenticated"` para que el browser
 * renueve el token y reintente una vez. El header NUNCA se loguea.
 */

/**
 * Mensajes de cara al usuario. El backend responde en ingles y en vocabulario
 * de dominio: leerlo para mostrarlo haria que cambiar una excepcion alla rompa
 * un cartel acá.
 */
const MESSAGES = {
  missing: "Faltan datos obligatorios.",
  /**
   * Ojo con el tono: esto se muestra cuando el backend rechazo el FORMATO de
   * algun campo, y no sabemos de cual. Por eso sugiere en vez de afirmar — la
   * version anterior daba por hecho que el problema era el telefono, y cuando
   * no lo era mandaba a la persona a corregir un campo que estaba bien.
   *
   * Ya no menciona el 15: el WhatsApp se valida y normaliza en esta ruta
   * antes de llegar al backend (ver `POST`), con su propio mensaje. Lo mismo
   * el email, las redes y el largo de los textos libres
   * (lib/proveedores/registration.ts). Si este cartel aparece, el problema es
   * otro campo, o esas reglas quedaron atras de las del backend.
   */
  invalid:
    "Revisá los datos: hay un campo con un formato que no podemos aceptar.",
  /**
   * El catalogo se cachea hasta cinco minutos, asi que alguien puede estar
   * completando el formulario con una lista que dejo de estar vigente. No es
   * culpa suya y no se arregla revisando ningun campo: se arregla recargando,
   * y hay que decirselo.
   */
  "invalid-services":
    "El listado de servicios se actualizó mientras completabas el " +
    "formulario. Recargá la página y volvé a marcar los tuyos.",
  /**
   * La landing valida el prefijo y el tamano del logo, pero solo el backend
   * abre la imagen: un JPG renombrado a .png, una imagen animada o una
   * corrupta llegan hasta alla. Mismo texto que la validacion local, porque se
   * corrige igual (caso real del 2026-11-03: un taller vio el cartel generico
   * y no supo que el problema era el logo).
   */
  "invalid-logo": providersContent.form.logo.invalid,
  duplicate:
    "Ya tenemos tu solicitud con ese email y la estamos revisando. Te vamos a " +
    "escribir por WhatsApp.",
  /** Lo reemplaza el formulario por su propio texto (con el link para volver a entrar). */
  unauthenticated: providersContent.form.session.expired,
  unknown: "Algo salió mal. Por favor intentá de nuevo.",
} as const;

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

/** Vacío y ausente son lo mismo: el backend rechaza los strings en blanco. */
const asOptionalString = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;

  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
};

const asOptionalNumber = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

const MODALITY_VALUES = ["en_local", "a_domicilio", "ambas"] as const;
type Modality = (typeof MODALITY_VALUES)[number];

const asOptionalModality = (value: unknown): Modality | undefined =>
  typeof value === "string" &&
  (MODALITY_VALUES as readonly string[]).includes(value)
    ? (value as Modality)
    : undefined;

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: MESSAGES.invalid }, { status: 400 });
  }

  const businessName = asOptionalString(body.taller);
  const rawWhatsapp = asOptionalString(body.whatsapp);
  const email = asOptionalString(body.email);
  const address = asOptionalString(body.direccion);

  if (!businessName || !rawWhatsapp || !email || !address) {
    return NextResponse.json({ error: MESSAGES.missing }, { status: 400 });
  }

  // El WhatsApp se normaliza ACÁ y al backend viaja la forma canonica
  // (`549` + 10 digitos, la que acepta `WhatsappNumber`). Antes viajaba tal
  // cual lo escribia la persona y el VO rechazaba, con razon, un
  // `0381 15 456-7890`: un numero valido escrito a la argentina terminaba en
  // el cartel generico de "formato que no podemos aceptar", sin decir cual.
  // `parseArWhatsapp` sabe sacar el 0 y el 15 (es la misma regla de `/pedido`
  // y `/api/presupuesto`) y, cuando de verdad no se puede, dice que falta.
  // El formulario ya valida lo mismo; esto cubre a quien llega sin pasar por el.
  const phone = parseArWhatsapp(rawWhatsapp);
  if (!phone.ok) {
    return NextResponse.json(
      { error: whatsappErrorMessage(phone.error, phone.diff) },
      { status: 400 },
    );
  }
  const whatsapp = phone.canonical;

  // Email y textos libres se validan ACÁ con las reglas del backend (ver
  // `PROVIDER_TEXT_MAX_LENGTH` e `isValidProviderEmail`): lo que el backend
  // rechaza vuelve como el cartel generico de `invalid`, que no dice que campo
  // corregir. El formulario ya valida lo mismo; esto cubre a quien llega sin
  // pasar por el.
  if (!isValidProviderEmail(email)) {
    return NextResponse.json(
      { error: providersContent.form.email.invalid },
      { status: 400 },
    );
  }

  const serviceOther = asOptionalString(body.service_other);
  const howFound = asOptionalString(body.how_found);
  const howFoundOther = asOptionalString(body.how_found_other);
  const hours = asOptionalString(body.hours);
  const tooLong = findTooLongProviderText({
    taller: businessName,
    direccion: address,
    hours,
    service_other: serviceOther,
    how_found: howFound,
    how_found_other: howFoundOther,
  });
  if (tooLong) {
    return NextResponse.json(
      { error: providersContent.form.textTooLong[tooLong] },
      { status: 400 },
    );
  }

  const profile = parseProviderProfileFields(body.description, body.social_links);
  if (!profile.ok) {
    return NextResponse.json({ error: profile.kind === "description" ? providersContent.form.description.invalid : providersContent.form.social.invalid }, { status: 400 });
  }

  // Conserva compatibilidad con formularios abiertos antes de este deploy.
  const hasBrandCoverage = typeof body.works_all_brands === "boolean";
  const worksAllBrands = hasBrandCoverage
    ? body.works_all_brands === true
    : body.brand_specialized === "no";
  const declaredBrands = worksAllBrands ? [] : asStringArray(body.brands);
  const specializedBrands = asStringArray(body.specialized_brands);
  if (
    hasBrandCoverage &&
    !validBrandSelection(worksAllBrands, declaredBrands, specializedBrands)
  ) {
    return NextResponse.json(
      { error: providersContent.form.brands.invalid },
      { status: 400 },
    );
  }
  const logoDataUrl = asOptionalString(body.logo_data_url);
  if (
    logoDataUrl &&
    (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(
      logoDataUrl,
    ) ||
      Buffer.byteLength(logoDataUrl.split(",")[1], "base64") >
        PROVIDER_LOGO_MAX_BYTES)
  ) {
    return NextResponse.json(
      { error: providersContent.form.logo.invalid },
      { status: 400 },
    );
  }

  // Geocode de `address`, capturado en el cliente al elegir una sugerencia de
  // Google Places. Los cuatro viajan juntos o ninguno (el formulario ya lo
  // garantiza), pero se revalida acá tambien: nunca mandar coordenadas sin
  // localidad/provincia al backend, ni viceversa.
  const latitude = asOptionalNumber(body.latitude);
  const longitude = asOptionalNumber(body.longitude);
  const locality = asOptionalString(body.locality);
  const province = asOptionalString(body.province);
  const hasGeo =
    latitude !== undefined &&
    longitude !== undefined &&
    locality !== undefined &&
    province !== undefined;

  // Código del folleto y UTM del QR: opcionales y NUNCA frenan el alta. Lo
  // que no se puede mandar (vacío, más de 32 caracteres, caracteres raros) se
  // omite: el backend respondería 400 y se perdería el registro entero. Sin
  // código, la respuesta sale con `sealCodeApplied: false` y el formulario
  // avisa que se puede canjear después.
  const sealCode = sendableSealCode(asOptionalString(body.seal_code));
  const utmSource = sendableUtm(asOptionalString(body.utm_source));
  const utmMedium = sendableUtm(asOptionalString(body.utm_medium));

  const result = await submitPartnerApplication({
    businessName,
    whatsapp,
    email,
    address,
    ...(profile.description ? { description: profile.description } : {}),
    ...(profile.socialLinks ? { socialLinks: profile.socialLinks } : {}),
    declaredServices: asStringArray(body.services),
    declaredBrands,
    ...(hasBrandCoverage ? { worksAllBrands, specializedBrands } : {}),
    ...(logoDataUrl ? { logoDataUrl } : {}),
    declaredFuelTypes: asStringArray(body.fuel_types),
    // Estos tres se perdian dentro de la celda "Notas". Ahora tienen columna.
    vehicleTypes: asStringArray(body.vehicle_types),
    serviceOther,
    howFound,
    howFoundOther,
    ...(hasGeo ? { latitude, longitude, locality, province } : {}),
    hours,
    modality: asOptionalModality(body.modality),
    ...(sealCode ? { sealCode } : {}),
    ...(utmSource ? { utmSource } : {}),
    ...(utmMedium ? { utmMedium } : {}),
  }, { authorization: forwardableAuthorization(req.headers.get("authorization")) });

  if (result.ok) {
    return NextResponse.json({ success: true, id: result.id, sealCodeApplied: result.sealCodeApplied });
  }

  // El 409 del backend sale de acá como EXITO con un mensaje. Para la persona
  // que completa el formulario, "ya te tenemos anotado" no es un fallo: un
  // cartel rojo la haria reintentar o pensar que el sitio esta roto.
  if (result.kind === "duplicate") {
    return NextResponse.json({
      success: true,
      alreadyRegistered: true,
      message: MESSAGES.duplicate,
    });
  }

  // Token vencido o inválido: distinguible del resto para que el browser lo
  // renueve y reintente UNA vez con el header (nunca sin él).
  if (result.kind === "unauthenticated") {
    return NextResponse.json(
      { ok: false, kind: "unauthenticated", error: MESSAGES.unauthenticated },
      { status: 401 },
    );
  }

  // 502 solo para `unknown`: ahi el que fallo es el backend, no esta ruta ni
  // quien completo el formulario. Los dos sabores de "invalid" son 400 porque
  // hay algo que la persona puede corregir.
  return NextResponse.json(
    { error: MESSAGES[result.kind] },
    { status: result.kind === "unknown" ? 502 : 400 },
  );
}
