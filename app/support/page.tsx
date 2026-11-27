import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { SupportForm } from "@/components/forms/support-form";
import { Icon } from "@/components/ui/icon";
import { Section } from "@/components/ui/section";
import { supportCopy } from "@/lib/content/forms";
import { createMetadata } from "@/lib/seo/metadata";
import {
  breadcrumbSchema,
  graph,
  organizationSchema,
  webPageSchema,
} from "@/lib/seo/schema";

const TITLE = "Soporte: contacto por problemas con la app";
const DESCRIPTION =
  "¿Tenés un problema con AutoLibre? Escribinos desde este formulario y te respondemos en menos de 24 h hábiles. Un humano lee cada mensaje, no un bot.";
const HEADING_ID = "soporte-titulo";
const PATH = "/support";

export const metadata: Metadata = createMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PATH,
});

const schema = graph(
  organizationSchema(),
  webPageSchema({ name: TITLE, description: DESCRIPTION, path: PATH }),
  breadcrumbSchema([
    { name: "Inicio", path: "/" },
    { name: "Soporte", path: PATH },
  ]),
);

export default function SupportPage() {
  return (
    <>
      <PageShell currentPath={PATH}>
        <Section tone="muted" spacing="md" container="content" aria-labelledby={HEADING_ID}>
          <div className="mx-auto grid max-w-250 items-start gap-12 lg:grid-cols-2">
            <div>
              <h1 id={HEADING_ID} className="font-display text-[2rem] font-bold text-ink md:text-[2.375rem]">
                {supportCopy.title}
              </h1>
              <p className="mt-5 text-[1.0625rem] leading-relaxed text-ink/72">
                {supportCopy.subtitle}
              </p>
              <ul className="mt-8 flex flex-col gap-3.5">
                {supportCopy.highlights.map((highlight) => (
                  <li key={highlight} className="flex items-start gap-3">
                    <Icon
                      name="check"
                      size={18}
                      className="mt-1 shrink-0 text-brand"
                    />
                    <span className="text-[0.9375rem] text-ink/80">
                      {highlight}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <SupportForm />
          </div>
        </Section>
      </PageShell>

      <JsonLd schema={schema} />
    </>
  );
}
