import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/legal-page";
import { JsonLd } from "@/components/seo/json-ld";
import { terminosContent } from "@/lib/content/terminos";
import { siteConfig } from "@/lib/seo/config";
import { createMetadata } from "@/lib/seo/metadata";
import {
  breadcrumbSchema,
  graph,
  organizationSchema,
  webPageSchema,
} from "@/lib/seo/schema";

// Texto pendiente de revisión legal y de los datos de la SAS (en formación):
// ver el comentario de `lib/content/terminos.ts`.
const { title: TITLE, description: DESCRIPTION, breadcrumb, updatedAt } = terminosContent;
const { acceptance, service, liability, ip, changes, law, contact } = terminosContent;
const PATH = "/terminos";

export const metadata: Metadata = createMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PATH,
});

const schema = graph(
  organizationSchema(),
  webPageSchema({ name: TITLE, description: DESCRIPTION, path: PATH }),
  breadcrumbSchema([
    { name: breadcrumb.home, path: "/" },
    { name: breadcrumb.current, path: PATH },
  ]),
);

export default function TerminosPage() {
  const email = siteConfig.contact.email;

  return (
    <>
      <LegalPage title={TITLE} updatedAt={updatedAt}>
        <h2>{acceptance.title}</h2>
        <p>{acceptance.body}</p>

        <h2>{service.title}</h2>
        {service.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <p>
          {service.providers.before}
          <Link href={service.providers.link.href}>{service.providers.link.label}</Link>
          {service.providers.after}
        </p>

        <h2>{liability.title}</h2>
        <p>{liability.body}</p>

        <h2>{ip.title}</h2>
        <p>{ip.body}</p>

        <h2>{changes.title}</h2>
        <p>{changes.body}</p>

        <h2>{law.title}</h2>
        <p>{law.body}</p>

        <h2>{contact.title}</h2>
        <p>
          {contact.before}
          <a href={`mailto:${email}`}>{email}</a>.
        </p>
      </LegalPage>
      <JsonLd schema={schema} />
    </>
  );
}
