/**
 * Sellos de un negocio (`seals: [{ slug, name }]` en `GET /partners`,
 * `GET /partners/:id` y `/partner-profiles`) y sus códigos de canje.
 *
 * Un sello lo otorga un socio de AutoLibre: hoy, «Equipado por
 * Autodiagnóstico» (el taller compró un escáner de Autodiagnóstico; cada venta
 * trae un folleto con QR y un código de un solo uso). El backend es la única
 * fuente: la landing solo muestra lo que llega y manda el código tal cual lo
 * tipeó o escaneó la persona, normalizado.
 *
 * Módulo puro (sin alias `@/` ni imports de la app): lo usan el server, las
 * islas y la ruta `/api/provider`.
 */

export type PartnerSeal = { readonly slug: string; readonly name: string };

/** Slug del sello de Autodiagnóstico (backend: `equipped-by-autodiagnostico`). */
export const AUTODIAGNOSTICO_SEAL_SLUG = "equipped-by-autodiagnostico";

/**
 * Tope del backend (`@MaxLength(32)` en `POST /partner-applications` y en el
 * canje). Un código más largo NO se manda: en el alta sería un 400 que
 * frenaría el registro entero, y el registro nunca se pierde por un código.
 */
export const SEAL_CODE_MAX_LENGTH = 32;

/** Tope de `utmSource` / `utmMedium` en el backend (`@MaxLength(100)`). */
export const UTM_MAX_LENGTH = 100;

/** Lo que va después del prefijo en un código impreso: 8 símbolos (`7KQ4M9P2`). */
const PRINTED_BODY = /^([A-Z0-9]{4})([A-Z0-9]{4})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * `seals` del backend ⇒ lista sin duplicados. Ausente o con otra forma
 * (respuesta vieja, cache) ⇒ `[]`: nunca rompe una tarjeta ni un perfil.
 */
export function parseSeals(value: unknown): PartnerSeal[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const seals: PartnerSeal[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const slug = typeof raw.slug === "string" ? raw.slug.trim() : "";
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!slug || !name || seen.has(slug)) continue;
    seen.add(slug);
    seals.push({ slug, name });
  }
  return seals;
}

/** Mayúsculas y sin espacios: la forma en que se compara y se manda un código. */
function compactSealCode(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\s+/g, "").toUpperCase();
}

/**
 * Lo que tipeó o escaneó la persona ⇒ el código a mandar: mayúsculas y sin
 * espacios. Si empieza con el prefijo de un socio conocido (`knownPrefixes`,
 * ej. `["ADX"]`) y sin guiones tiene la forma impresa (prefijo + 8), se
 * devuelve con los guiones del folleto (`adx 7kq4m9p2` ⇒ `ADX-7KQ4-M9P2`),
 * así se ve igual que en el papel. Cualquier otro código queda tal cual: la
 * forma la decide cada socio y el backend acepta igual cualquier variante.
 */
export function normalizeSealCode(raw: string | null | undefined, knownPrefixes: readonly string[] = []): string {
  const compact = compactSealCode(raw);
  const bare = compact.replace(/-/g, "");
  for (const rawPrefix of knownPrefixes) {
    const prefix = rawPrefix.toUpperCase();
    if (!prefix || !bare.startsWith(prefix)) continue;
    const match = PRINTED_BODY.exec(bare.slice(prefix.length));
    if (match) return `${prefix}-${match[1]}-${match[2]}`;
  }
  return compact;
}

/**
 * El sello de un código según su prefijo, o `null` si no es de ningún socio
 * conocido. Matchea `PREFIJO-…` o, en un código sin guiones, el prefijo al
 * principio (`ADX7KQ4M9P2`). Es solo para mostrar el sello antes de mandar:
 * el backend es el que decide si el código vale y qué sello otorga.
 *
 * `registry` es el registro slug ⇒ visual (`SEAL_VISUALS`); se recibe por
 * parámetro para que este módulo siga sin imports de la app.
 */
export function findSealByCode<T extends { readonly codePrefix?: string }>(
  raw: string | null | undefined,
  registry: Readonly<Record<string, T>>,
): { readonly slug: string; readonly entry: T } | null {
  const code = compactSealCode(raw);
  if (!code) return null;
  const dashless = !code.includes("-");
  for (const [slug, entry] of Object.entries(registry)) {
    const prefix = entry.codePrefix?.toUpperCase();
    if (!prefix) continue;
    if (code.startsWith(`${prefix}-`) || (dashless && code.length > prefix.length && code.startsWith(prefix))) {
      return { slug, entry };
    }
  }
  return null;
}

/**
 * El código si se puede mandar (mayúsculas, sin espacios), o `null`: vacío,
 * más largo que el tope del backend o con algo que no sea letras, números o
 * guiones. Genérico a propósito: no exige la forma de ningún socio. `null` en el
 * alta = no se manda (y se avisa que no se aplicó); nunca frena el registro.
 */
export function sendableSealCode(raw: string | null | undefined): string | null {
  const code = compactSealCode(raw);
  if (!code || code.length > SEAL_CODE_MAX_LENGTH) return null;
  return /^[A-Z0-9-]+$/.test(code) ? code : null;
}

/** Un `utm_*` que se puede mandar (texto corto y visible), o `null`. */
export function sendableUtm(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value || value.length > UTM_MAX_LENGTH) return null;
  return /^[\p{L}\p{N}._~+-]+$/u.test(value) ? value : null;
}

// ── Canje desde "Mi negocio" (`POST /partners/:partnerId/seal-redemptions`) ──

export type SealRedemptionResult =
  /** 200. `alreadyHadSeal`: ya lo tenía (el código NO se gastó). Igual es éxito. */
  | { readonly kind: "success"; readonly seal: PartnerSeal; readonly alreadyHadSeal: boolean }
  /** 404 (o 400 por el código): inválido o ya usado. A propósito, sin distinguir. */
  | { readonly kind: "invalid" }
  /** 403: la cuenta no es miembro activo de ese negocio. */
  | { readonly kind: "forbidden" }
  /** 401 o sin token: la sesión venció. */
  | { readonly kind: "unauthenticated" }
  /** Red caída, 5xx o una respuesta que no cumple el contrato. */
  | { readonly kind: "unknown" };

/** Respuesta HTTP del canje ⇒ resultado. Nunca tira. */
export function parseSealRedemptionResponse(status: number, body: unknown): SealRedemptionResult {
  if (status === 404 || status === 400) return { kind: "invalid" };
  if (status === 403) return { kind: "forbidden" };
  if (status === 401) return { kind: "unauthenticated" };
  if (status !== 200 || !isRecord(body)) return { kind: "unknown" };
  const [seal] = parseSeals([body.seal]);
  if (!seal) return { kind: "unknown" };
  return { kind: "success", seal, alreadyHadSeal: body.alreadyHadSeal === true };
}

/** Suma un sello a la lista si no estaba (después de un canje). */
export function withSeal(seals: readonly PartnerSeal[], seal: PartnerSeal): PartnerSeal[] {
  return seals.some((item) => item.slug === seal.slug) ? [...seals] : [...seals, seal];
}

/**
 * Tienda de Autodiagnóstico, el socio del sello: los proveedores de la red
 * tienen 5% de descuento en todo el sitio. El descuento lo aplica
 * Autodiagnóstico de su lado (no hay cupón que mostrar); de este lado solo
 * se manda al proveedor con UTMs para medir cada ubicación del banner.
 */
export const AUTODIAGNOSTICO_STORE_URL = "https://autodiagnostico.com.ar/";

/**
 * Dónde se muestra el banner de Autodiagnóstico. Viaja como `utm_content`.
 * Solo para proveedores: nunca en el Home, `/pedido`, `/descarga`, el blog,
 * el directorio ni los perfiles públicos.
 */
export const AUTODIAGNOSTICO_PLACEMENTS = {
  /** Resumen de "Mi negocio" (`/cuenta`), junto a "Sellos". */
  cuenta: "cuenta",
  /** Pantalla de estado después de enviar el alta. */
  registroExito: "registro-exito",
  /** Landing "Sumá tu negocio" (`/proveedores/registro`), como beneficio (sin sesión). */
  registro: "registro",
} as const;

export type AutodiagnosticoPlacement = (typeof AUTODIAGNOSTICO_PLACEMENTS)[keyof typeof AUTODIAGNOSTICO_PLACEMENTS];

/** Link a la tienda con `utm_source=autolibre&utm_medium=banner&utm_content={placement}`. */
export function autodiagnosticoUrl(placement: AutodiagnosticoPlacement): string {
  const url = new URL(AUTODIAGNOSTICO_STORE_URL);
  url.searchParams.set("utm_source", "autolibre");
  url.searchParams.set("utm_medium", "banner");
  url.searchParams.set("utm_content", placement);
  return url.toString();
}
