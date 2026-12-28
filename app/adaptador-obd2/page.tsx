import type { Metadata } from "next";
import { connection } from "next/server";
import { CompatibilityChecker } from "@/components/adaptador-obd2/compatibility-checker";
import { ResultPanel, ResultText, WhatsappButton } from "@/components/adaptador-obd2/result-panel";
import { PageShell } from "@/components/layout/page-shell";
import { Breadcrumbs } from "@/components/marketing/breadcrumbs";
import { FaqAccordion } from "@/components/marketing/faq-accordion";
import { NumberedSteps } from "@/components/marketing/numbered-steps";
import { sectionLead, sectionTitle } from "@/components/marketing/styles";
import { JsonLd } from "@/components/seo/json-ld";
import { ButtonAnchor } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Section } from "@/components/ui/section";
import { StoreLinks } from "@/components/ui/store-links";
import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { fetchCompatibility } from "@/lib/compatibility/api";
import { connectedByBrand, connectedOnly } from "@/lib/compatibility/lookup";
import {
  ADAPTADOR_OBD2_PATH,
  adaptadorObd2Content,
  compatibilityCheckerContent,
} from "@/lib/content/adaptador-obd2";
import { allFaqItems } from "@/lib/content/faq";
import { siteContent } from "@/lib/content/site";
import { createMetadata } from "@/lib/seo/metadata";
import {
  breadcrumbSchema,
  faqPageSchema,
  graph,
  organizationSchema,
  softwareApplicationSchema,
  webPageSchema,
} from "@/lib/seo/schema";
import { whatsappUrl } from "@/lib/whatsapp";

const { meta, hero, unavailable, about, steps, tested, faq } = adaptadorObd2Content;

export const metadata: Metadata = createMetadata({
  title: meta.title,
  description: meta.description,
  path: ADAPTADOR_OBD2_PATH,
});

const breadcrumbs = [
  { name: meta.homeBreadcrumb, path: "/" },
  { name: meta.breadcrumb, path: ADAPTADOR_OBD2_PATH },
];

const faqItems = faq.ids.map((id) => {
  const item = allFaqItems.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`[adaptador-obd2] no existe la pregunta "${id}"`);
  return item;
});

const schema = graph(
  organizationSchema(),
  webPageSchema({ name: meta.title, description: meta.description, path: ADAPTADOR_OBD2_PATH }),
  softwareApplicationSchema(),
  breadcrumbSchema(breadcrumbs),
  faqPageSchema(faqItems),
);

/**
 * `/adaptador-obd2` (AUT-97): split con el buscador de compatibilidad y su
 * respuesta; abajo, qué hace el adaptador, cómo se conecta, los autos
 * probados y las preguntas.
 *
 * La única isla es `CompatibilityChecker`. La lista de autos probados va
 * entera en el HTML del server: es el contenido indexable de la página.
 *
 * Sin datos del backend, el panel ofrece WhatsApp y `connection()` evita que
 * ese render degradado reemplace al bueno en el caché ISR (mismo criterio que
 * `/proveedores/registro`).
 */
export default async function AdaptadorObd2Page() {
  const entries = await fetchCompatibility();
  if (entries === null) await connection();

  const connected = connectedOnly(entries ?? []);
  const testedBrands = connectedByBrand(connected);

  const intro = (
    <>
      <Breadcrumbs items={breadcrumbs} label={adaptadorObd2Content.breadcrumbsLabel} />
      <h1
        id="adaptador-obd2-titulo"
        className="mt-4 font-display text-4xl leading-tight font-bold tracking-tight text-balance text-fg md:text-5xl"
      >
        {hero.title}
      </h1>
      <p className={`mt-4 max-w-140 ${sectionLead}`}>{hero.lead}</p>
    </>
  );

  return (
    <>
      <PageShell currentPath={ADAPTADOR_OBD2_PATH}>
        <Section tone="card" spacing="sm" aria-labelledby="adaptador-obd2-titulo" className="border-t-0">
          {connected.length > 0 ? (
            <CompatibilityChecker entries={connected}>{intro}</CompatibilityChecker>
          ) : (
            <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
              <div className="min-w-0 lg:py-6">{intro}</div>
              <ResultPanel>
                <ResultText icon="car" title={unavailable.title}>
                  <p>{unavailable.body}</p>
                </ResultText>
                <div className="mt-7 flex flex-wrap gap-3">
                  <WhatsappButton
                    href={whatsappUrl(compatibilityCheckerContent.whatsappText(null))}
                  />
                </div>
              </ResultPanel>
            </div>
          )}
        </Section>

        <Section tone="canvas" spacing="md" aria-labelledby="que-hace-titulo">
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <h2 id="que-hace-titulo" className={sectionTitle}>
                {about.title}
              </h2>
              <p className={`mt-4 ${sectionLead}`}>{about.lead}</p>
              <ButtonAnchor
                href={whatsappUrl(about.buyText)}
                target="_blank"
                rel="noopener noreferrer"
                variant="whatsapp"
                size="48"
                className="mt-7"
                data-analytics-event={ANALYTICS_EVENTS.whatsappClicked}
                data-analytics-placement="adaptador_obd2_compra"
              >
                <Icon name="whatsapp" size={20} strokeWidth={1.8} />
                {about.buyCta}
                <span className="sr-only"> {siteContent.nav.externalHint}</span>
              </ButtonAnchor>
            </div>
            <dl className="border-t border-fg lg:col-span-7">
              {about.facts.map((fact) => (
                <div
                  key={fact.id}
                  className="grid gap-1 border-b border-card-line py-5 sm:grid-cols-3 sm:gap-6"
                >
                  <dt className="font-display text-lg font-semibold text-fg">{fact.term}</dt>
                  <dd className="text-base text-fg-muted sm:col-span-2">{fact.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>

        <Section tone="card" spacing="md" aria-labelledby="como-se-conecta-titulo">
          <h2 id="como-se-conecta-titulo" className={sectionTitle}>
            {steps.title}
          </h2>
          <NumberedSteps steps={steps.items} className="mt-8" />
          <StoreLinks placement="adaptador_obd2" className="mt-10" />
        </Section>

        {connected.length > 0 ? (
          <Section tone="canvas" spacing="md" aria-labelledby="autos-probados-titulo">
            <h2 id="autos-probados-titulo" className={sectionTitle}>
              {tested.title}
            </h2>
            <p className={`mt-4 max-w-170 ${sectionLead}`}>{tested.lead}</p>
            {/* Columnas CSS: las marcas tienen largos muy distintos y una grilla
                dejaría huecos. El orden de lectura sigue siendo el del DOM. */}
            <div className="mt-10 gap-x-12 sm:columns-2 lg:columns-3">
              {testedBrands.map((group) => (
                <div key={group.brand} className="mb-8 break-inside-avoid">
                  <h3 className="border-b border-fg pb-2 font-display text-lg font-semibold text-fg">
                    {group.brand}
                  </h3>
                  <ul>
                    {group.cars.map((car) => (
                      <li
                        key={`${car.model}-${car.trim}-${car.year}`}
                        className="flex justify-between gap-4 border-b border-card-line py-2.5 text-base text-fg-muted"
                      >
                        <span className="min-w-0">
                          <span className="font-semibold text-fg">
                            {car.model} {car.year}
                          </span>{" "}
                          {car.trim}
                        </span>
                        <span className="shrink-0">{tested.count(car.connectedVehicles)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>
        ) : null}

        <Section tone="card" spacing="md" aria-labelledby="preguntas-adaptador-titulo">
          <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
            <h2 id="preguntas-adaptador-titulo" className={`lg:col-span-4 ${sectionTitle}`}>
              {faq.title}
            </h2>
            <FaqAccordion items={faqItems} openFirst className="lg:col-span-8" />
          </div>
        </Section>
      </PageShell>
      <JsonLd schema={schema} />
    </>
  );
}
