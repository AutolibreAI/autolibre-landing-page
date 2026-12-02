import { after, NextRequest, NextResponse } from "next/server";
import { sendMetaCapiEvent } from "@/lib/analytics/meta-capi";
import {
  ANALYTICS_EVENTS,
  LEAD_SOURCES,
  QUOTE_FLOWS,
  QUOTE_MODULE_PLACEMENTS,
  QUOTE_TABS,
  type AnalyticsProps,
  type QuoteFlow,
  type QuoteModulePlacement,
  type QuoteTab,
} from "@/lib/analytics/events";
import { META_EVENTS } from "@/lib/analytics/meta-pixel";
import { capturePostHogServerEvent, posthogIdOrNull } from "@/lib/analytics/posthog-server";
import { sanitizeAttribution } from "@/lib/attribution";
import { whatsappErrorMessage } from "@/lib/content/presupuesto";
import { requestFlowContent } from "@/lib/content/request-flow";
import { parseArWhatsapp } from "@/lib/phone";
import { canonicalPlate } from "@/lib/plate";
import { parseQuoteDetails, type QuoteDetails } from "@/lib/quote-details";
import { siteConfig } from "@/lib/seo/config";
import { VEHICLE_LOOKUP_LIMITS, type VehicleLookupSnapshot } from "@/lib/vehicle-lookup";

/**
 * ID de deduplicación que genera el navegador (`createMetaEventId`). Es
 * opcional y nunca invalida el pedido: si no viene o no tiene forma de UUID
 * razonable, simplemente no se manda el `Lead` server-side (sin ID, Meta lo
 * contaría dos veces junto con el del Pixel).
 */
const META_EVENT_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

function metaEventIdOrNull(raw: unknown): string | null {
  return typeof raw === "string" && META_EVENT_ID_PATTERN.test(raw) ? raw : null;
}

/**
 * Qué flujo mandó el pedido (`modal` o `page`). Opcional y cerrado: cualquier
 * otro valor se descarta y el evento de PostHog sale sin `flow`. Nunca
 * invalida el pedido.
 */
function quoteFlowOrNull(raw: unknown): QuoteFlow | null {
  return raw === QUOTE_FLOWS.modal || raw === QUOTE_FLOWS.page ? raw : null;
}

const QUOTE_TAB_VALUES = new Set<string>(Object.values(QUOTE_TABS));
const QUOTE_MODULE_PLACEMENT_VALUES = new Set<string>(Object.values(QUOTE_MODULE_PLACEMENTS));

/**
 * Pestaña y ubicación del módulo de pedido, si el pedido vino de ahí.
 * Opcionales y cerrados, igual que `quoteFlow`: solo viajan a PostHog (al
 * backend no llegan: su DTO rechaza campos desconocidos).
 */
function quoteTabOrNull(raw: unknown): QuoteTab | null {
  return typeof raw === "string" && QUOTE_TAB_VALUES.has(raw) ? (raw as QuoteTab) : null;
}

function quotePlacementOrNull(raw: unknown): QuoteModulePlacement | null {
  return typeof raw === "string" && QUOTE_MODULE_PLACEMENT_VALUES.has(raw)
    ? (raw as QuoteModulePlacement)
    : null;
}

/**
 * `QUOTE_DETAILS_ENABLED=true` prende los detalles del pedido (`timing`,
 * `preferredDate`, `partsSupply`, `mileageKm`) hacia el backend. Apagado (o
 * sin la variable), la route los ignora y el body que sale es EXACTAMENTE el
 * de antes: el DTO del backend tiene `forbidNonWhitelisted` y un backend sin
 * esos campos desplegados respondería 400. Se prende cuando el backend que
 * los acepta esté en producción.
 */
function quoteDetailsEnabled(): boolean {
  return process.env.QUOTE_DETAILS_ENABLED === "true";
}

/** Primer hop de `x-forwarded-for` (el cliente real detrás del proxy). */
function clientIpFrom(req: NextRequest): string | undefined {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("x-real-ip")?.trim() || undefined;
}

/**
 * Patente obligatoria en los dos clientes (pedido de producto, 2026-11-30):
 * ausente o vacía es `undefined` (400 "falta"); presente pero mal formada es
 * `null` (400 "inválida").
 */
function parsePlate(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === "string" && raw.trim() === "") return undefined;
  return canonicalPlate(raw);
}

/**
 * `AUTOLIBRE_API_URL` tiene que ser la base sin `/api/v1` (misma convención
 * que `lib/autolibre-api.ts`), pero si alguien la carga con el sufijo puesto
 * (típico al copiar la URL de Swagger) el fetch de abajo terminaba pidiendo
 * `/api/v1/api/v1/quote-requests` y el backend respondía 404. Se normaliza
 * acá para no depender de que la variable esté cargada exactamente bien.
 */
function normalizeApiBaseUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed.replace(/\/api\/v1$/i, "") || null;
}

function finiteCoordinate(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

function trimmedOrNull(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * `device` y no `typed` cuando hay coordenadas: la landing no tiene GPS, pero
 * una sugerencia elegida en el Autocomplete de Google Places trae un geocode
 * tan confiable como el del teléfono — el modal solo manda lat/lng cuando
 * vienen de ahí (se limpian si la persona edita el texto a mano). Sin
 * coordenadas, es `typed`: la persona escribió la dirección sin elegir
 * ninguna sugerencia.
 */
function buildLocation(
  address: string,
  rawLatitude: unknown,
  rawLongitude: unknown,
  rawLocality: unknown,
  rawProvince: unknown,
) {
  const latitude = finiteCoordinate(rawLatitude);
  const longitude = finiteCoordinate(rawLongitude);

  if (latitude === null || longitude === null) {
    return { source: "typed" as const, address };
  }

  return {
    source: "device" as const,
    latitude,
    longitude,
    address,
    locality: trimmedOrNull(rawLocality) ?? undefined,
    province: trimmedOrNull(rawProvince) ?? undefined,
  };
}

/**
 * `fileId`s de `POST /api/presupuesto/fotos`. El formato y el tope (6) los
 * valida el backend; acá solo se filtra a un array de strings no vacío.
 */
function problemPhotoFileIdsOrUndefined(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ids = raw.filter((id): id is string => typeof id === "string" && id.trim() !== "");
  return ids.length > 0 ? ids : undefined;
}

function boundedOrNull(raw: unknown, max: number): string | null {
  const value = trimmedOrNull(raw);
  return value !== null && value.length <= max ? value : null;
}

/**
 * Rearma el snapshot de clasific.ar campo por campo. Llega del browser, así
 * que es dato del cliente: se reconstruye con solo los campos que el DTO del
 * backend declara (un campo de más daría 400 por `forbidNonWhitelisted`) y con
 * sus mismos límites.
 *
 * Ante cualquier cosa rara devuelve `undefined` y el pedido viaja sin el
 * campo: es opcional, y un lookup malformado nunca puede hacer fallar un alta
 * que sin él entraba. Lo mismo si la patente consultada no es la del pedido.
 */
function buildVehicleLookup(raw: unknown, plate: string): VehicleLookupSnapshot | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const snapshot = raw as Record<string, unknown>;

  if (canonicalPlate(snapshot.queriedPlate) !== plate) return undefined;

  const make = boundedOrNull(snapshot.make, VEHICLE_LOOKUP_LIMITS.make);
  const model = boundedOrNull(snapshot.model, VEHICLE_LOOKUP_LIMITS.model);
  if (!make || !model) return undefined;

  const fetchedAtMs =
    typeof snapshot.fetchedAt === "string" ? Date.parse(snapshot.fetchedAt) : Number.NaN;
  if (Number.isNaN(fetchedAtMs)) return undefined;

  const year =
    Number.isInteger(snapshot.year) &&
    (snapshot.year as number) >= VEHICLE_LOOKUP_LIMITS.minYear &&
    (snapshot.year as number) <= VEHICLE_LOOKUP_LIMITS.maxYear
      ? (snapshot.year as number)
      : null;

  let currentLocation: VehicleLookupSnapshot["currentLocation"] = null;
  if (snapshot.currentLocation && typeof snapshot.currentLocation === "object") {
    const { city, province } = snapshot.currentLocation as Record<string, unknown>;
    const location = {
      city: boundedOrNull(city, VEHICLE_LOOKUP_LIMITS.locationArea),
      province: boundedOrNull(province, VEHICLE_LOOKUP_LIMITS.locationArea),
    };
    currentLocation = location.city || location.province ? location : null;
  }

  return {
    queriedPlate: plate,
    fetchedAt: new Date(fetchedAtMs).toISOString(),
    make,
    model,
    year,
    currentLocation,
  };
}

/**
 * Registra el pedido en `autolibre-backend-hex` vía su endpoint público
 * `POST /api/v1/quote-requests` (canal "web", sin auth — pensado para esto,
 * ver autolibre-ddl-ddd.md). No mandamos `vehicleId`: ese campo espera un
 * `vehicles.id` de una cuenta logueada, no el resultado anónimo del lookup
 * de /api/vehicle-lookup. Ese resultado viaja aparte, como `vehicleLookup`
 * (ver `buildVehicleLookup`), y el backend lo deja en `raw_submission`.
 *
 * Dos clientes, los dos con patente obligatoria: el modal de la home
 * (checkbox de consentimiento + snapshot del auto confirmado) y la pestaña
 * Taller del módulo de pedido (Home y `/pedido`: checkbox de consentimiento
 * + snapshot si el lookup terminó a tiempo). El lookup de la patente lo hace
 * SIEMPRE el browser contra `/api/vehicle-lookup`: esta route no consulta
 * clasific.ar (sería una segunda llamada con cuota por el mismo pedido).
 *
 * El WhatsApp se valida con `parseArWhatsapp` (la misma regla que los forms)
 * y viaja normalizado (`549XXXXXXXXXX`): es la forma canónica que guarda el
 * `WhatsappNumber` del backend, que además RECHAZA el `15` local
 * (`11 15 2345 6789`) que acá sí sabemos sacar.
 *
 * Responde `{ success, id, publicCode }`; `publicCode` es `AL-1042`.
 */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const {
    plate: rawPlate,
    description,
    contactPhone,
    address,
    latitude,
    longitude,
    locality,
    province,
    contactEmail,
    consent,
    vehicleLookup: rawVehicleLookup,
    metaEventId: rawMetaEventId,
    posthogDistinctId: rawPosthogDistinctId,
    posthogSessionId: rawPosthogSessionId,
    quoteFlow: rawQuoteFlow,
    quoteTab: rawQuoteTab,
    quotePlacement: rawQuotePlacement,
    timing: rawTiming,
    preferredDate: rawPreferredDate,
    partsSupply: rawPartsSupply,
    mileageKm: rawMileageKm,
    attribution: rawAttribution,
    problemPhotoFileIds: rawProblemPhotoFileIds,
  } = body;

  const plate = parsePlate(rawPlate);
  const phone = parseArWhatsapp(contactPhone);
  const trimmedDescription = typeof description === "string" ? description.trim() : "";
  const trimmedAddress = typeof address === "string" ? address.trim() : "";

  if (plate === undefined) {
    return NextResponse.json({ error: "Ingresá la patente de tu vehículo." }, { status: 400 });
  }
  if (plate === null) {
    return NextResponse.json({ error: "Ingresá una patente válida." }, { status: 400 });
  }
  if (!phone.ok) {
    return NextResponse.json(
      { error: whatsappErrorMessage(phone.error, phone.diff) },
      { status: 400 },
    );
  }
  if (!trimmedAddress) {
    return NextResponse.json({ error: "Ingresá una dirección válida." }, { status: 400 });
  }
  if (!trimmedDescription) {
    return NextResponse.json({ error: "Contanos qué necesita tu auto." }, { status: 400 });
  }
  if (consent !== true) {
    return NextResponse.json(
      { error: "Necesitamos tu consentimiento explícito para continuar." },
      { status: 400 },
    );
  }

  // Detalles del pedido: solo con el flag prendido se validan y viajan.
  // Apagado, se ignoran (no dan 400): el form del Home los manda siempre.
  let details: QuoteDetails = {};
  if (quoteDetailsEnabled()) {
    const parsed = parseQuoteDetails({
      timing: rawTiming,
      preferredDate: rawPreferredDate,
      partsSupply: rawPartsSupply,
      mileageKm: rawMileageKm,
    });
    if (!parsed.ok) {
      return NextResponse.json(
        { error: requestFlowContent.serverErrors[parsed.error] },
        { status: 400 },
      );
    }
    details = parsed.details;
  }

  const apiUrl = normalizeApiBaseUrl(process.env.AUTOLIBRE_API_URL);
  if (!apiUrl) {
    return NextResponse.json(
      { error: "El servicio no está disponible en este momento." },
      { status: 503 },
    );
  }

  const trimmedEmail = typeof contactEmail === "string" ? contactEmail.trim() : "";
  // Snapshot del lookup que hizo el browser (modal: auto confirmado; Taller:
  // patente validada). Solo si es de la misma patente (`buildVehicleLookup`).
  const vehicleLookup = buildVehicleLookup(rawVehicleLookup, plate);
  // Atribución de campaña (`lib/attribution.ts`): dato del cliente, se vuelve
  // a sanear (allow-list de las 10 claves, solo strings, mismos topes). Una
  // inválida nunca hace fallar el pedido: viaja sin el campo. El backend
  // acepta `attribution` desde `feat/quote-request-attribution`: tiene que
  // estar desplegado ANTES que esta route (con `forbidNonWhitelisted`, un
  // backend sin el campo responde 400).
  const attribution = sanitizeAttribution(rawAttribution);
  const problemPhotoFileIds = problemPhotoFileIdsOrUndefined(rawProblemPhotoFileIds);

  try {
    const response = await fetch(`${apiUrl}/api/v1/quote-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "web",
        // Opcional en el backend, obligatoria acá (ver arriba).
        plate,
        description: trimmedDescription,
        contactPhone: phone.canonical,
        location: buildLocation(trimmedAddress, latitude, longitude, locality, province),
        ...(trimmedEmail ? { contactEmail: trimmedEmail } : {}),
        ...(vehicleLookup ? { vehicleLookup } : {}),
        // Detalles (vacío con el flag apagado). `preferredDate` solo existe
        // con `timing: "date"`: lo garantiza `parseQuoteDetails`.
        ...(details.timing ? { timing: details.timing } : {}),
        ...(details.preferredDate ? { preferredDate: details.preferredDate } : {}),
        ...(details.partsSupply ? { partsSupply: details.partsSupply } : {}),
        ...(details.mileageKm !== undefined ? { mileageKm: details.mileageKm } : {}),
        // Solo con el flag prendido y una atribución válida; si no, sin la clave.
        ...(attribution ? { attribution } : {}),
        ...(problemPhotoFileIds ? { problemPhotoFileIds } : {}),
      }),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const message = data?.message ?? "No pudimos registrar tu pedido. Por favor intentá de nuevo.";
      return NextResponse.json(
        { error: Array.isArray(message) ? message.join(" ") : message },
        { status: response.status >= 500 ? 502 : 400 },
      );
    }

    const id = data?.id as string | undefined;
    // Código corto y legible del pedido (`AL-1042`, sin `#`: el `#` lo pone
    // la UI) para mostrárselo a la persona y que lo cite por WhatsApp. El
    // backend siempre lo manda; si igual faltara, la UI lo omite.
    const publicCode =
      typeof data?.publicCode === "string" && data.publicCode.trim() !== ""
        ? data.publicCode.trim().replace(/^#+/, "")
        : null;

    // `Lead` server-side SOLO con el pedido ya registrado, y con `after()` para
    // no demorar la respuesta. Headers y cookies se leen acá, no adentro del
    // callback: el request ya está en mano y no hace falta `headers()`.
    const metaEventId = metaEventIdOrNull(rawMetaEventId);
    if (metaEventId) {
      const capiEvent = {
        eventName: META_EVENTS.lead,
        eventId: metaEventId,
        eventSourceUrl: req.headers.get("referer") || `${siteConfig.url}/pedido`,
        clientIp: clientIpFrom(req),
        userAgent: req.headers.get("user-agent") || undefined,
        fbp: req.cookies.get("_fbp")?.value,
        fbc: req.cookies.get("_fbc")?.value,
        // Se hashea en `sendMetaCapiEvent`: a Meta sólo llega el SHA-256.
        phone: phone.canonical,
      };
      after(() => sendMetaCapiEvent(capiEvent));
    }

    // `quote_submitted` en PostHog, también SOLO con el pedido registrado y
    // con `after()`. Se une a la persona y la sesión del navegador con los
    // IDs que mandó `posthog-js` (ver `capturePostHogServerEvent`). Props sin
    // datos personales: nada de WhatsApp, correo, zona, patente ni
    // descripción; del auto, sólo marca/modelo/año si se validó.
    const flow = quoteFlowOrNull(rawQuoteFlow);
    const tab = quoteTabOrNull(rawQuoteTab);
    const placement = quotePlacementOrNull(rawQuotePlacement);
    const posthogProperties: AnalyticsProps = {
      // Igual que el `Lead` del Pixel: `lead_source: "form"` sólo en `/pedido`
      // (lo separa del `Lead` de sus botones de WhatsApp); el modal va sin él.
      ...(flow === QUOTE_FLOWS.page ? { lead_source: LEAD_SOURCES.form } : {}),
      ...(flow ? { flow } : {}),
      // Solo desde el módulo de pedido: de qué pestaña y de qué página.
      ...(tab ? { tab } : {}),
      ...(placement ? { placement } : {}),
      has_plate: Boolean(plate),
      vehicle_identified: Boolean(vehicleLookup),
      ...(vehicleLookup
        ? {
            vehicle_make: vehicleLookup.make,
            vehicle_model: vehicleLookup.model,
            ...(vehicleLookup.year !== null ? { vehicle_year: vehicleLookup.year } : {}),
          }
        : {}),
      has_email: Boolean(trimmedEmail),
      location_from_suggestion:
        finiteCoordinate(latitude) !== null && finiteCoordinate(longitude) !== null,
      // Detalles del pedido: solo lo que viajó al backend (nada con el flag
      // apagado). Sin la fecha ni el kilometraje en sí.
      ...(details.timing ? { timing: details.timing } : {}),
      ...(details.partsSupply ? { parts_supply: details.partsSupply } : {}),
      ...(quoteDetailsEnabled() ? { has_mileage: details.mileageKm !== undefined } : {}),
    };
    const posthogEvent = {
      event: ANALYTICS_EVENTS.quoteSubmitted,
      distinctId: posthogIdOrNull(rawPosthogDistinctId),
      sessionId: posthogIdOrNull(rawPosthogSessionId),
      properties: posthogProperties,
    };
    after(() => capturePostHogServerEvent(posthogEvent));

    return NextResponse.json({ success: true, id, publicCode });
  } catch (error) {
    console.error("[presupuesto] error al llamar al backend", error);
    return NextResponse.json(
      { error: "No pudimos registrar tu pedido. Por favor intentá de nuevo." },
      { status: 502 },
    );
  }
}
