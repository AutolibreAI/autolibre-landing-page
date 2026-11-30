import {
  ANALYTICS_CATALOG,
  type AnalyticsEventName,
  type AnalyticsEventProps,
  type AnalyticsProps,
} from "./events";
import { pushToDataLayer } from "./gtm";
import { capturePostHog } from "./posthog";

/**
 * UN solo punto de medición en el navegador: manda el evento del catálogo a
 * PostHog y al `dataLayer` de Google Tag Manager, a los que estén (cada uno
 * es no-op sin su variable de entorno). Nunca rompe la página ni bloquea:
 * PostHog encola hasta cargar y el `dataLayer` es la cola de GTM.
 *
 * - PostHog recibe todos los props, salvo los eventos que manda el server
 *   (`posthog: "server"` en el catálogo): esos acá sólo van a GTM.
 * - GTM recibe TODOS los eventos del catálogo con todos sus props, también
 *   `quote_submitted`: no tiene contraparte server, así que no se duplica.
 *   El catálogo no admite datos personales, por eso no hay filtro acá. Sin
 *   pageview manual en las navegaciones: lo resuelve GTM (ver `gtm.ts`).
 */
export function track<E extends AnalyticsEventName>(
  event: E,
  props?: AnalyticsEventProps[E],
): void {
  trackUnchecked(event, props as AnalyticsProps | undefined);
}

/**
 * `track` sin el tipado por evento: para el listener delegado, que arma los
 * props desde atributos `data-*` ya validados contra el catálogo.
 */
export function trackUnchecked(
  event: AnalyticsEventName,
  props?: AnalyticsProps,
): void {
  const entry = ANALYTICS_CATALOG[event];
  const cleanProps = props ? withoutUndefined(props) : undefined;

  if (entry.posthog === "client") capturePostHog(event, cleanProps);

  // `event` al final: ningún prop puede pisar el nombre del evento.
  pushToDataLayer({ ...cleanProps, event });
}

function withoutUndefined(props: AnalyticsProps): AnalyticsProps {
  return Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  );
}
