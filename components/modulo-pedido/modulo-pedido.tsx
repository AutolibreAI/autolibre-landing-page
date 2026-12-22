import Image from "next/image";
import Link from "next/link";
import { ButtonAnchor } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  ANALYTICS_EVENTS,
  LEAD_SOURCES,
  QUOTE_MODULE_PLACEMENTS,
  QUOTE_TABS,
  type QuoteModulePlacement,
  type QuoteTab,
} from "@/lib/analytics/events";
import {
  APP_VINCULADA,
  moduloPedidoContent,
  type ConsultaContent,
} from "@/lib/content/modulo-pedido";
import { INQUIRY_KINDS, type InquiryTab } from "@/lib/consulta-inquiry";
import { requestFlowContent } from "@/lib/content/request-flow";
import { siteContent } from "@/lib/content/site";
import { cn } from "@/lib/utils";
import { ordersWhatsappUrl } from "@/lib/whatsapp";
import { ModuloAppPromo } from "./modulo-app-promo";
import { ModuloConsultaForm } from "./modulo-consulta-form";
import { ModuloForm } from "./modulo-form";
import { ModuloTabs } from "./modulo-tabs";

const copy = moduloPedidoContent;

type ModuloPedidoProps = {
  /** Dónde está montado: viaja como `placement` en todos sus eventos. */
  readonly placement: QuoteModulePlacement;
  /**
   * Nivel de los títulos de los paneles de Auxilio, Multas, Seguros y
   * Financiación. Lo decide la
   * página según su outline: `h2` si el módulo cuelga del `h1`. (El resto
   * del pedido pasa en la pantalla limpia, con su propio `h2`.)
   */
  readonly headingLevel?: "h2" | "h3";
  /** Prefijo de los ids. Default: el `placement`. */
  readonly idPrefix?: string;
  readonly className?: string;
};

/**
 * Módulo de pedido (rediseño 2026-11, fase 3): pestañas Taller / Auxilio /
 * Multas / Seguros / Financiación (las dos últimas desde el 2026-11-27), la
 * barra "¿Qué le pasa?" + "¿Dónde estás?" + "Pedir
 * presupuestos", los chips de "Lo más pedido" y, al pedir, la pantalla limpia
 * con el resto del pedido (`RequestFlowOverlay`). Lo montan el Home y `/pedido`.
 *
 * Server Component. Todo lo que se lee (pestañas, labels, chips, paneles de
 * los aliados, WhatsApp) sale en el HTML del server; los íconos son
 * `next/image` renderizados acá. Islas de cliente, tres y hoja:
 *
 * - `ModuloTabs`: qué pestaña está elegida (recibe íconos y paneles hechos).
 * - `ModuloForm`: el form de Taller (estado, validación, Places, envío). El
 *   paso final es la pantalla limpia `RequestFlowOverlay`.
 *   El bloque de la app de la confirmación (`ModuloAppPromo`: capturas, QR,
 *   tiendas) se arma acá y la isla solo lo monta al enviar.
 * - `ModuloConsultaForm`: el form de Seguros y el de Financiación (una
 *   instancia por pestaña; el título y la bajada del panel salen de acá).
 *   Dos pasos como Taller: barra en la página y el resto en la pantalla
 *   limpia (`CleanScreen`, la misma de Taller).
 *
 * Mapeo con el backend: solo Taller registra un pedido (`/api/presupuesto`).
 * Auxilio y Multas llevan a los aliados del Home (Asistir24 y Sin
 * Fotomultas). Seguros y Financiación se envían por formulario y se
 * registran en el backend por `/api/consulta` (ver
 * `modulo-consulta-form.tsx` y `lib/consulta-inquiry.ts`).
 */
export function ModuloPedido({
  placement,
  headingLevel = "h2",
  idPrefix = placement,
  className,
}: ModuloPedidoProps) {
  const Heading = headingLevel;
  const taller = copy.taller;
  // Igual que los WhatsApp de `/pedido`: abrir el chat ahí es la conversión
  // de la campaña (`Lead`); en el resto del sitio es un `Contact`.
  const isPedido = placement === QUOTE_MODULE_PLACEMENTS.pedido;
  const leadSource = isPedido ? LEAD_SOURCES.whatsapp : undefined;

  const whatsappProps = (tab: QuoteTab) => ({
    target: "_blank",
    rel: "noopener noreferrer",
    "data-analytics-event": ANALYTICS_EVENTS.whatsappClicked,
    "data-analytics-placement": placement,
    "data-analytics-tab": tab,
    "data-analytics-lead-source": leadSource,
  });

  const externalHint = <span className="sr-only"> {siteContent.nav.externalHint}</span>;

  /**
   * Panel de una pestaña sin form: título, bajada y un CTA que sale del sitio.
   * `whatsapp`: el CTA abre un chat (Auxilio → Asistir24), así que lleva la
   * variante y el ícono de WhatsApp, igual que el de Taller.
   */
  function partnerPanel(
    panel: { title: string; body: string; cta: { label: string; href: string } },
    ctaProps: Record<string, string | undefined>,
    { whatsapp = false }: { whatsapp?: boolean } = {},
  ) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-panel border border-control-line bg-card p-5 text-left md:p-7">
        <div className="min-w-0 flex-1 basis-80">
          <Heading className="font-display text-xl font-bold text-fg md:text-2xl">
            {panel.title}
          </Heading>
          <p className="mt-1 text-base text-fg-muted">{panel.body}</p>
        </div>
        <ButtonAnchor
          href={panel.cta.href}
          variant={whatsapp ? "whatsapp" : "primary"}
          size="56"
          className="max-sm:w-full max-sm:whitespace-normal"
          {...ctaProps}
        >
          {whatsapp && <Icon name="whatsapp" size={22} strokeWidth={1.8} />}
          {panel.cta.label}
          {externalHint}
        </ButtonAnchor>
      </div>
    );
  }

  const partnerCtaProps = (tab: QuoteTab) => ({
    target: "_blank",
    rel: "noopener noreferrer",
    "data-analytics-event": ANALYTICS_EVENTS.quotePartnerClicked,
    "data-analytics-placement": placement,
    "data-analytics-tab": tab,
  });

  /**
   * Panel de una pestaña de consulta (Seguros, Financiación): el form como
   * isla hoja. A la isla le llegan datos y un solo elemento como prop: el
   * link a `/privacidad` del consentimiento.
   * Sin tarjeta ni título (2026-12-04): la consulta arranca con una barra
   * igual a la de Taller, en el mismo lugar y al mismo ancho, así cambiar de
   * pestaña no corre nada.
   */
  function consultaPanel(tab: InquiryTab, panel: ConsultaContent) {
    return (
      <div className="text-left">
        <ModuloConsultaForm
          idPrefix={idPrefix}
          tab={tab}
          placement={placement}
          kind={INQUIRY_KINDS[tab]}
          copy={panel}
          // `key`: slot que la isla monta entre hermanos (ver AGENTS.md, "Slots").
          // En otra pestaña: salir de acá perdería lo que la persona cargó.
          privacyLink={
            <Link
              key="privacy"
              href="/privacidad"
              target="_blank"
              className="font-semibold text-fg underline underline-offset-4 hover:text-brand-hover"
            >
              {panel.consent.privacyLink}
              {externalHint}
            </Link>
          }
          whatsappBase={ordersWhatsappUrl("")}
          externalHint={siteContent.nav.externalHint}
          leadSource={leadSource}
        />
      </div>
    );
  }

  /**
   * "¿Preferís chatear?" + WhatsApp, en todas las pestañas (2026-12-04). En
   * Taller va entre la barra y "Lo más pedido" con "Pedilo por WhatsApp"; en
   * el resto, debajo del panel con "Escribinos" y un mensaje por pestaña. En
   * `/pedido` pesa más (botón de 56px y "Lo más rápido…" debajo): ahí abrir el
   * chat es la conversión de la campaña de Meta y, hasta el 27/11, era el CTA
   * principal del hero. Se decide en el server por `placement`: sin CLS.
   * `key`: en el Home de Taller este `<p>` es el slot mismo (ver AGENTS.md,
   * "Slots").
   */
  function whatsappPrompt(tab: QuoteTab, label: string, text: string, key?: string) {
    return (
      <p key={key} className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2 text-control text-fg-muted">
        {taller.whatsapp.prompt}
        <ButtonAnchor
          href={ordersWhatsappUrl(text)}
          variant="whatsapp"
          size={isPedido ? "56" : "44"}
          className={isPedido ? "max-sm:w-full" : undefined}
          {...whatsappProps(tab)}
        >
          <Icon name="whatsapp" size={isPedido ? 22 : 20} strokeWidth={1.8} />
          {label}
          {externalHint}
        </ButtonAnchor>
      </p>
    );
  }

  function whatsappBlock(tab: QuoteTab, label: string, text: string, key?: string) {
    if (!isPedido) return whatsappPrompt(tab, label, text, key);
    return (
      <div key={key} className="flex flex-col items-center gap-2.5">
        {whatsappPrompt(tab, label, text)}
        <p className="flex items-center justify-center gap-2 text-sm text-fg-muted">
          <Icon name="clock" size={16} className="shrink-0 text-brand-hover" />
          {taller.whatsapp.pedidoNote}
        </p>
      </div>
    );
  }

  /** Las pestañas que no son Taller: el panel y, debajo, el chat. */
  function withChat(tab: Exclude<QuoteTab, "taller">, panel: React.ReactNode) {
    return (
      <div className="flex flex-col gap-4.5">
        {panel}
        {whatsappBlock(tab, copy.chat.label, copy.chat.text[tab])}
      </div>
    );
  }

  // Todo elemento que viaja como prop a `ModuloForm` lleva `key`: la isla los
  // monta entre hermanos y RSC los valida como hijos de una lista (ver
  // AGENTS.md, "Slots de Server a Client").
  const tallerPanel = (
    <ModuloForm
      idPrefix={idPrefix}
      placement={placement}
      copy={{
        problema: taller.problema,
        zona: taller.zona,
        next: taller.next,
        chipsLabel: taller.chips.label,
        contact: taller.contact,
        sent: taller.sent,
        requestFlow: requestFlowContent,
      }}
      chips={taller.chips.items.map((chip) => ({
        id: chip.id,
        label: chip.label,
        // `key`: slot que la isla monta entre hermanos (ver AGENTS.md, "Slots").
        icon: (
          <Image
            key={chip.id}
            src={chip.icon.src}
            alt=""
            width={chip.icon.width}
            height={chip.icon.height}
            sizes="28px"
            unoptimized
            className="size-7 shrink-0"
          />
        ),
      }))}
      whatsapp={whatsappBlock(
        QUOTE_TABS.taller,
        taller.whatsapp.label,
        taller.whatsapp.text,
        "whatsapp",
      )}
      consentLinks={{
        // En otra pestaña: salir de acá perdería lo que la persona cargó.
        terms: (
          <Link
            key="terms"
            href="/terminos"
            target="_blank"
            className="font-semibold text-fg underline underline-offset-4 hover:text-brand-hover"
          >
            {taller.contact.consent.termsLink}
            {externalHint}
          </Link>
        ),
        privacy: (
          <Link
            key="privacy"
            href="/privacidad"
            target="_blank"
            className="font-semibold text-fg underline underline-offset-4 hover:text-brand-hover"
          >
            {taller.contact.consent.privacyLink}
            {externalHint}
          </Link>
        ),
      }}
      sentIcon={
        <span
          key="sent-icon"
          aria-hidden="true"
          className="flex size-13 shrink-0 items-center justify-center rounded-full bg-brand-50 text-action"
        >
          <Icon name="check" size={26} strokeWidth={2.4} />
        </span>
      }
      appLinked={APP_VINCULADA}
      appPromo={
        <ModuloAppPromo
          key="app-promo"
          placement={placement}
          // Cuelga del `h2` de la confirmación, en la pantalla limpia.
          headingLevel="h3"
        />
      }
    />
  );

  const panels: Record<QuoteTab, React.ReactNode> = {
    taller: tallerPanel,
    auxilio: withChat(
      QUOTE_TABS.auxilio,
      partnerPanel(copy.auxilio, partnerCtaProps(QUOTE_TABS.auxilio), { whatsapp: true }),
    ),
    multas: withChat(QUOTE_TABS.multas, partnerPanel(copy.multas, partnerCtaProps(QUOTE_TABS.multas))),
    seguros: withChat(QUOTE_TABS.seguros, consultaPanel(QUOTE_TABS.seguros, copy.seguros)),
    financiacion: withChat(
      QUOTE_TABS.financiacion,
      consultaPanel(QUOTE_TABS.financiacion, copy.financiacion),
    ),
  };

  return (
    <div className={cn("w-full text-left", className)}>
      <ModuloTabs
        idPrefix={idPrefix}
        label={copy.tablistLabel}
        placement={placement}
        tabs={copy.tabs.map((tab) => ({
          id: tab.id,
          label: tab.label,
          // `key`: slot que la isla monta entre hermanos (ver AGENTS.md, "Slots").
          icon: (
            <Image
              key={tab.id}
              src={tab.icon.src}
              alt=""
              width={tab.icon.width}
              height={tab.icon.height}
              sizes="52px"
              unoptimized
              className="size-13"
            />
          ),
          panel: panels[tab.id],
        }))}
      />
    </div>
  );
}
