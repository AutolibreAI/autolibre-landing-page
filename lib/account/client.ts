import { parsePartnerDetailResponse, type PartnerProfileResult } from "@/lib/account/partner-profile";
import { parsePlanLimits } from "@/lib/account/plan-state";
import { parsePlans, type BillingPlan } from "@/lib/partner-billing/checkout";
import { apiBaseUrl, readJson, type GetToken } from "@/lib/partner-claims/client";
import { parseSealRedemptionResponse, type SealRedemptionResult } from "@/lib/proveedores/seals";

/**
 * Lecturas de "Mi negocio" DESDE EL BROWSER, como las de la contratación
 * (`lib/partner-billing/client.ts`): `NEXT_PUBLIC_AUTOLIBRE_API_URL`, sin
 * cookies y nunca tiran. Las dos de acá son públicas (sin token); las que
 * piden la cuenta (membresías, suscripción, baja) viven en
 * `lib/partner-billing/client.ts` y se reusan tal cual.
 */

const LOG = "[cuenta]";

/** `GET /partners/{partnerId}`: el perfil que ve la app (ver `partner-profile.ts`). */
export async function fetchPartnerProfile(partnerId: string): Promise<PartnerProfileResult> {
  const base = apiBaseUrl();
  if (!base) {
    console.error(`${LOG} falta NEXT_PUBLIC_AUTOLIBRE_API_URL: no se puede leer el perfil.`);
    return { kind: "unknown" };
  }
  try {
    const response = await fetch(`${base}/partners/${encodeURIComponent(partnerId)}`, {
      credentials: "omit",
      cache: "no-store",
    });
    const result = parsePartnerDetailResponse(response.status, await readJson(response));
    if (result.kind === "unknown") {
      console.error(`${LOG} no se pudo leer el perfil (${response.status})`, {
        requestId: response.headers.get("x-request-id"),
      });
    }
    return result;
  } catch (error) {
    console.error(`${LOG} no se pudo leer el perfil:`, error);
    return { kind: "unknown" };
  }
}

export type PlanCatalog = {
  readonly plans: readonly BillingPlan[];
  /** Tope mensual de pedidos por WhatsApp por código de plan pago. */
  readonly limits: Readonly<Record<string, number>>;
};

/** `GET /billing/plans` (público): precio, prueba y tope de cada plan pago. `null` si falla. */
export async function fetchPlanCatalog(): Promise<PlanCatalog | null> {
  const base = apiBaseUrl();
  if (!base) return null;
  try {
    const response = await fetch(`${base}/billing/plans`, { credentials: "omit", cache: "no-store" });
    if (!response.ok) {
      console.error(`${LOG} no se pudieron leer los planes (${response.status})`);
      return null;
    }
    const body = await readJson(response);
    return { plans: parsePlans(body), limits: parsePlanLimits(body) };
  } catch (error) {
    console.error(`${LOG} no se pudieron leer los planes:`, error);
    return null;
  }
}

/**
 * `POST /partners/{partnerId}/seal-redemptions` con el Bearer de Clerk: canjea
 * el código de un sello (folleto de Autodiagnóstico) para ese negocio. Nunca
 * tira. El código NUNCA se loguea: es un secreto de un solo uso (el backend
 * también lo saca de sus logs).
 */
export async function redeemSealCode(partnerId: string, code: string, getToken: GetToken): Promise<SealRedemptionResult> {
  const base = apiBaseUrl();
  if (!base) {
    console.error(`${LOG} falta NEXT_PUBLIC_AUTOLIBRE_API_URL: no se puede canjear el sello.`);
    return { kind: "unknown" };
  }
  try {
    const token = await getToken();
    if (!token) return { kind: "unauthenticated" };
    const response = await fetch(`${base}/partners/${encodeURIComponent(partnerId)}/seal-redemptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      credentials: "omit",
      cache: "no-store",
    });
    const result = parseSealRedemptionResponse(response.status, await readJson(response));
    if (result.kind === "unknown" || result.kind === "forbidden") {
      console.error(`${LOG} canje de sello rechazado (${response.status}, ${result.kind})`, {
        requestId: response.headers.get("x-request-id"),
      });
    }
    return result;
  } catch (error) {
    console.error(`${LOG} no se pudo llamar al canje de sello:`, error);
    return { kind: "unknown" };
  }
}
