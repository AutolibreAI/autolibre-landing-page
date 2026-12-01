/**
 * Atribución de campaña del pedido (campaña "Antes de la ruta", 2026-12).
 *
 * Al entrar al sitio por CUALQUIER página, la isla `AttributionCapture` (en
 * `app/layout.tsx`) lee los parámetros de campaña de la URL de entrada y los
 * guarda en `localStorage` por 30 días. Al enviar un pedido, el form lee lo
 * guardado y lo manda a `/api/presupuesto` como `attribution`; la route lo
 * vuelve a sanear (`sanitizeAttribution`) y lo reenvía al backend.
 *
 * Reglas (last touch):
 * - La visita trae algún `utm_*`, `gclid` o `fbclid` → se pisa el registro
 *   entero, con `captured_at` = ahora.
 * - La visita no trae ninguno → el registro guardado queda intacto (nunca se
 *   pisa con un referrer suelto).
 * - Nada guardado y sin parámetros → no se guarda nada (orgánico / directo =
 *   sin atribución).
 * - Más de 30 días desde `captured_at` → se descarta.
 *
 * Módulo puro y sin imports (lo prueban `scripts/attribution/*.test.ts` con
 * `node --test`): solo `captureOnEntry` y `readStoredAttribution` tocan el
 * navegador, y siempre dentro de un try/catch.
 */

/** Clave única en `localStorage`. */
export const ATTRIBUTION_STORAGE_KEY = "al_attribution";

/** 30 días desde `captured_at`. */
export const ATTRIBUTION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Topes de largo (después del trim). Los mismos en el cliente y en la route. */
export const ATTRIBUTION_LIMITS = {
  utm: 100,
  utmTerm: 200,
  clickId: 500,
  url: 2000,
} as const;

/** Forma exacta (snake_case) que viaja al backend. Lo que falta va `null`. */
export type Attribution = {
  readonly utm_source: string | null;
  readonly utm_medium: string | null;
  readonly utm_campaign: string | null;
  readonly utm_content: string | null;
  readonly utm_term: string | null;
  readonly gclid: string | null;
  readonly fbclid: string | null;
  readonly referrer: string | null;
  readonly landing_url: string | null;
  /** ISO 8601. */
  readonly captured_at: string;
};

/** Parámetros de la URL que cuentan como "visita de campaña". */
export const CAMPAIGN_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "gclid",
  "fbclid",
] as const;

type CampaignParam = (typeof CAMPAIGN_PARAMS)[number];

/**
 * Tope y normalización de cada parámetro. Convención de campañas:
 * minúsculas con guiones, así que source/medium/campaign/content se pasan a
 * minúsculas. `utm_term` (la keyword) y los click IDs van tal cual: los IDs
 * de Google y Meta distinguen mayúsculas.
 */
const PARAM_RULES: Record<CampaignParam, { readonly max: number; readonly lower: boolean }> = {
  utm_source: { max: ATTRIBUTION_LIMITS.utm, lower: true },
  utm_medium: { max: ATTRIBUTION_LIMITS.utm, lower: true },
  utm_campaign: { max: ATTRIBUTION_LIMITS.utm, lower: true },
  utm_content: { max: ATTRIBUTION_LIMITS.utm, lower: true },
  utm_term: { max: ATTRIBUTION_LIMITS.utmTerm, lower: false },
  gclid: { max: ATTRIBUTION_LIMITS.clickId, lower: false },
  fbclid: { max: ATTRIBUTION_LIMITS.clickId, lower: false },
};

/** Trim + tope de largo; vacío o no-string → `null`. */
function cleanString(raw: unknown, max: number, lower = false): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const capped = trimmed.slice(0, max);
  return lower ? capped.toLowerCase() : capped;
}

function cleanParam(param: CampaignParam, raw: unknown): string | null {
  const rule = PARAM_RULES[param];
  return cleanString(raw, rule.max, rule.lower);
}

/** Algún parámetro de campaña con valor. */
function hasCampaignParam(attribution: Attribution): boolean {
  return CAMPAIGN_PARAMS.some((param) => attribution[param] !== null);
}

/**
 * Referrer solo si es externo (otro host que el del sitio). El mismo host,
 * vacío o una URL que no parsea → `null`.
 */
export function externalReferrer(referrer: string, currentHost: string): string | null {
  const value = cleanString(referrer, ATTRIBUTION_LIMITS.url);
  if (!value) return null;
  try {
    const { host } = new URL(value);
    return host && host.toLowerCase() !== currentHost.toLowerCase() ? value : null;
  } catch {
    return null;
  }
}

export type EntryVisit = {
  /** `location.search` de la página de entrada (con o sin `?`). */
  readonly search: string;
  /** `origin + pathname + search` de la página de entrada, tal cual llegó. */
  readonly landingUrl: string;
  /** `document.referrer`. */
  readonly referrer: string;
  /** `location.host` del sitio, para saber si el referrer es externo. */
  readonly currentHost: string;
  readonly now: Date;
};

/**
 * Lo que aporta esta visita, o `null` si no trae ningún parámetro de campaña
 * (entonces no se toca lo guardado).
 */
export function captureAttribution(visit: EntryVisit): Attribution | null {
  const params = new URLSearchParams(visit.search);
  const record: Attribution = {
    utm_source: cleanParam("utm_source", params.get("utm_source")),
    utm_medium: cleanParam("utm_medium", params.get("utm_medium")),
    utm_campaign: cleanParam("utm_campaign", params.get("utm_campaign")),
    utm_content: cleanParam("utm_content", params.get("utm_content")),
    utm_term: cleanParam("utm_term", params.get("utm_term")),
    gclid: cleanParam("gclid", params.get("gclid")),
    fbclid: cleanParam("fbclid", params.get("fbclid")),
    referrer: externalReferrer(visit.referrer, visit.currentHost),
    landing_url: cleanString(visit.landingUrl, ATTRIBUTION_LIMITS.url),
    captured_at: visit.now.toISOString(),
  };
  return hasCampaignParam(record) ? record : null;
}

/**
 * Sanea una atribución que llega de afuera (el JSON de `localStorage` o el
 * body de `/api/presupuesto`): allow-list de las 10 claves, solo strings,
 * mismos topes y minúsculas que la captura, `captured_at` tiene que parsear
 * como fecha (sale normalizado a ISO). Sin ningún parámetro de campaña no es
 * una atribución válida. Cualquier otra cosa → `null`.
 */
export function sanitizeAttribution(raw: unknown): Attribution | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;

  if (typeof input.captured_at !== "string") return null;
  const capturedAtMs = Date.parse(input.captured_at);
  if (Number.isNaN(capturedAtMs)) return null;

  const record: Attribution = {
    utm_source: cleanParam("utm_source", input.utm_source),
    utm_medium: cleanParam("utm_medium", input.utm_medium),
    utm_campaign: cleanParam("utm_campaign", input.utm_campaign),
    utm_content: cleanParam("utm_content", input.utm_content),
    utm_term: cleanParam("utm_term", input.utm_term),
    gclid: cleanParam("gclid", input.gclid),
    fbclid: cleanParam("fbclid", input.fbclid),
    referrer: cleanString(input.referrer, ATTRIBUTION_LIMITS.url),
    landing_url: cleanString(input.landing_url, ATTRIBUTION_LIMITS.url),
    captured_at: new Date(capturedAtMs).toISOString(),
  };
  return hasCampaignParam(record) ? record : null;
}

/** Pasaron más de 30 días desde `captured_at`. */
export function isAttributionExpired(attribution: Attribution, now: Date): boolean {
  return now.getTime() - Date.parse(attribution.captured_at) > ATTRIBUTION_TTL_MS;
}

/** El registro guardado (texto crudo de `localStorage`), si es válido y vigente. */
export function parseStoredAttribution(raw: string | null, now: Date): Attribution | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const attribution = sanitizeAttribution(parsed);
  return attribution && !isAttributionExpired(attribution, now) ? attribution : null;
}

/**
 * Qué hacer con `localStorage` en la entrada: `write` (la visita trae
 * campaña: last touch), `remove` (lo guardado está vencido o roto) o `keep`.
 */
export type EntryDecision =
  | { readonly action: "write"; readonly record: Attribution }
  | { readonly action: "remove" }
  | { readonly action: "keep" };

export function decideOnEntry(
  captured: Attribution | null,
  storedRaw: string | null,
  now: Date,
): EntryDecision {
  if (captured) return { action: "write", record: captured };
  if (storedRaw !== null && !parseStoredAttribution(storedRaw, now)) {
    return { action: "remove" };
  }
  return { action: "keep" };
}

// ── Navegador ────────────────────────────────────────────────────────────

/**
 * Lo corre `AttributionCapture` una vez, después de hidratar. Nunca tira:
 * sin `localStorage` (modo privado estricto, almacenamiento bloqueado) el
 * pedido sale sin atribución y listo.
 */
export function captureOnEntry(): void {
  try {
    const { origin, pathname, search, host } = window.location;
    const now = new Date();
    const captured = captureAttribution({
      search,
      landingUrl: `${origin}${pathname}${search}`,
      referrer: document.referrer,
      currentHost: host,
      now,
    });
    const decision = decideOnEntry(
      captured,
      window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY),
      now,
    );
    if (decision.action === "write") {
      window.localStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(decision.record));
    } else if (decision.action === "remove") {
      window.localStorage.removeItem(ATTRIBUTION_STORAGE_KEY);
    }
  } catch {
    // Sin almacenamiento: no hay atribución, la página sigue igual.
  }
}

/** La atribución vigente para mandar con el pedido, o `null`. Nunca tira. */
export function readStoredAttribution(): Attribution | null {
  try {
    return parseStoredAttribution(
      window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY),
      new Date(),
    );
  } catch {
    return null;
  }
}
