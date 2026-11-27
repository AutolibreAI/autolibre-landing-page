"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  ALLIES,
  APP_STORES,
  CLICKABLE_EVENTS,
  DOWNLOAD_SECTIONS,
  LEAD_SOURCES,
  PARTNER_PLANS,
  PROVIDER_ACTIONS,
  QUOTE_CTA_PLACEMENTS,
  QUOTE_TABS,
  type AnalyticsEventName,
  type AnalyticsProps,
} from "@/lib/analytics/events";
import { META_PIXEL_ID, trackMetaPageView } from "@/lib/analytics/meta-pixel";
import { parseProviderAction, parseProviderAttr } from "@/lib/analytics/provider-attrs";
import { trackUnchecked } from "@/lib/analytics/track";

const LEAD_SOURCE_VALUES = new Set<string>(Object.values(LEAD_SOURCES));
const STORE_VALUES = new Set<string>(Object.values(APP_STORES));
const PLAN_VALUES = new Set<string>(Object.values(PARTNER_PLANS));
const PROVIDER_ACTION_VALUES = new Set<string>(Object.values(PROVIDER_ACTIONS));
const QUOTE_CTA_PLACEMENT_VALUES = new Set<string>(
  Object.values(QUOTE_CTA_PLACEMENTS),
);
const QUOTE_TAB_VALUES = new Set<string>(Object.values(QUOTE_TABS));
const DOWNLOAD_SECTION_VALUES = new Set<string>(Object.values(DOWNLOAD_SECTIONS));
const ALLY_VALUES = new Set<string>(Object.values(ALLIES));

/**
 * Isla hoja de la medición. No renderiza nada: sólo engancha dos cosas que
 * un Server Component no puede hacer.
 *
 * - `PageView` de Meta en cada navegación del router. El de la carga inicial
 *   ya lo mandó el stub del layout, así que el primer pathname se saltea.
 *   Sólo `usePathname` y NO `useSearchParams`: éste obliga a un `<Suspense>`
 *   y hace bailout a CSR, y los cambios de query no son páginas nuevas.
 *   PostHog NO pasa por acá: cuenta sus pageviews solo
 *   (`capture_pageview: "history_change"`, ver `lib/analytics/posthog.ts`).
 * - UN listener delegado de click: cualquier elemento con
 *   `data-analytics-event="whatsapp_clicked"` (o otro evento marcado
 *   `clickable` en el catálogo de `lib/analytics/events.ts`) sale por
 *   `track()` a PostHog y a Meta. Así los links medidos siguen siendo Server
 *   Components. En captura para que un `stopPropagation` ajeno no se coma el
 *   evento. Atributos opcionales que suman props:
 *   - `data-analytics-placement="hero"` → `placement` (qué ubicación del CTA
 *     convirtió).
 *   - `data-analytics-pedido` → `pedido: true` (el click vino después de
 *     dejar un pedido).
 *   - `data-analytics-lead-source="whatsapp"` → `lead_source` (de qué camino
 *     vino el `Lead`).
 *   - `data-analytics-store="app_store"` → `store`.
 *   - `data-analytics-quote-placement="hero"` → `placement` de
 *     `quote_cta_clicked` (CTA de presupuesto). Sólo acepta los valores de
 *     `QUOTE_CTA_PLACEMENTS`.
 *   - `data-analytics-provider="mecanica-barrancas"` → `provider` (slug del
 *     perfil; si no tiene formato de slug, se omite).
 *   - `data-analytics-action="call"` → `action` de `provider_action_clicked`.
 *   - `data-analytics-has-query` / `-has-zone` / `-has-category` →
 *     `has_query` / `has_zone` / `has_category: true` (qué filtros tenía el
 *     directorio de proveedores al quedar sin resultados; sólo presencia).
 *   - `data-analytics-plan="plus"` → `plan` de `plan_checkout_started` (sólo
 *     los valores de `PARTNER_PLANS`).
 *   - `data-analytics-tab="auxilio"` → `tab` (pestaña del módulo de pedido;
 *     sólo los valores de `QUOTE_TABS`).
 *   - `data-analytics-section="pedido_enviado"` → `section` (superficie de
 *     descarga; sólo los valores de `DOWNLOAD_SECTIONS`).
 *   - `data-analytics-ally="asistir24"` → `ally` de `ally_clicked` (sólo los
 *     valores de `ALLIES`).
 *   `data-analytics-event` acepta VARIOS nombres separados por espacio
 *   (`"app_store_clicked cta_download_click"`): cada uno sale con los mismos
 *   props. Se usa cuando un click nuevo no puede cortar la serie de uno que
 *   ya existe.
 *   `lead_source`, `store`, `action`, `plan` y el `placement` de presupuesto sólo aceptan los
 *   valores del catálogo; el resto se ignora para que un typo no abra una
 *   fuente nueva en los reportes.
 *   Nunca datos personales.
 */
export function AnalyticsEvents() {
  const pathname = usePathname();
  const lastPathname = useRef(pathname);

  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    if (META_PIXEL_ID) trackMetaPageView();
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const el = event.target.closest<HTMLElement>("[data-analytics-event]");
      const names = (el?.dataset.analyticsEvent ?? "")
        .split(/\s+/)
        .filter((name) => CLICKABLE_EVENTS.has(name));
      if (!el || names.length === 0) return;

      const props: AnalyticsProps = {};
      const placement = el.dataset.analyticsPlacement;
      if (placement) props.placement = placement;
      const quotePlacement = el.dataset.analyticsQuotePlacement;
      if (quotePlacement && QUOTE_CTA_PLACEMENT_VALUES.has(quotePlacement)) {
        props.placement = quotePlacement;
      }
      if (el.dataset.analyticsPedido !== undefined) props.pedido = true;
      if (el.dataset.analyticsHasQuery !== undefined) props.has_query = true;
      if (el.dataset.analyticsHasZone !== undefined) props.has_zone = true;
      if (el.dataset.analyticsHasCategory !== undefined) props.has_category = true;
      const leadSource = el.dataset.analyticsLeadSource;
      if (leadSource && LEAD_SOURCE_VALUES.has(leadSource)) {
        props.lead_source = leadSource;
      }
      const provider = parseProviderAttr(el.dataset.analyticsProvider);
      if (provider) props.provider = provider;
      const action = parseProviderAction(
        el.dataset.analyticsAction,
        PROVIDER_ACTION_VALUES,
      );
      if (action) props.action = action;
      const store = el.dataset.analyticsStore;
      if (store && STORE_VALUES.has(store)) props.store = store;
      const plan = el.dataset.analyticsPlan;
      if (plan && PLAN_VALUES.has(plan)) props.plan = plan;
      const tab = el.dataset.analyticsTab;
      if (tab && QUOTE_TAB_VALUES.has(tab)) props.tab = tab;
      const section = el.dataset.analyticsSection;
      if (section && DOWNLOAD_SECTION_VALUES.has(section)) props.section = section;
      const ally = el.dataset.analyticsAlly;
      if (ally && ALLY_VALUES.has(ally)) props.ally = ally;

      for (const name of names) {
        trackUnchecked(
          name as AnalyticsEventName,
          Object.keys(props).length > 0 ? props : undefined,
        );
      }
    }
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
