import { ButtonAnchor, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { compatibilityCheckerContent as copy } from "@/lib/content/adaptador-obd2";
import { siteContent } from "@/lib/content/site";

/** Mitad derecha del split: panel oscuro con la respuesta. */
export function ResultPanel({ children }: { readonly children: React.ReactNode }) {
  return (
    <div className="flex min-h-80 flex-col justify-end rounded-3xl bg-action p-7 text-white md:p-10 lg:min-h-full">
      {children}
    </div>
  );
}

export function ResultText({
  icon,
  title,
  children,
}: {
  readonly icon: React.ComponentProps<typeof Icon>["name"];
  readonly title: string;
  readonly children: React.ReactNode;
}) {
  return (
    <>
      <span aria-hidden="true" className="text-brand-200">
        <Icon name={icon} size={40} strokeWidth={1.8} />
      </span>
      {/* No es un heading: cambia con cada búsqueda y no va en el outline. */}
      <p className="mt-5 font-display text-3xl leading-tight font-bold tracking-tight text-balance md:text-4xl">
        {title}
      </p>
      <div className="mt-4 flex max-w-120 flex-col gap-2 text-lead text-on-dark">{children}</div>
    </>
  );
}

export function DownloadButton() {
  return (
    <ButtonLink href="/descarga" variant="accent" size="52">
      {copy.downloadCta}
    </ButtonLink>
  );
}

export function WhatsappButton({ href }: { readonly href: string }) {
  return (
    <ButtonAnchor
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      variant="outlineDark"
      size="52"
      data-analytics-event={ANALYTICS_EVENTS.whatsappClicked}
      data-analytics-placement="adaptador_obd2"
    >
      <Icon name="whatsapp" size={20} strokeWidth={1.8} />
      {copy.whatsappCta}
      <span className="sr-only"> {siteContent.nav.externalHint}</span>
    </ButtonAnchor>
  );
}
