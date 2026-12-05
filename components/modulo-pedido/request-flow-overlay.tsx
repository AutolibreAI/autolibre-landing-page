"use client";

import { useRef, useState } from "react";
import type { PlateCheck } from "@/components/pedido/pedido-client";
import { PhotoUpload } from "@/components/pedido/photo-upload";
import type { QuotePhoto } from "@/components/pedido/use-quote-photos";
import { Button } from "@/components/ui/button";
import { chipVariants } from "@/components/ui/chip";
import {
  FIELD_STATUS_PADDING,
  FieldStatusIcon,
  type FieldStatus,
} from "@/components/ui/field-status-icon";
import { pillInputVariants } from "@/components/ui/pill-input";
import { WhatsappInput } from "@/components/ui/whatsapp-input";
import type { moduloPedidoContent } from "@/lib/content/modulo-pedido";
import type { RequestFlowContent } from "@/lib/content/request-flow";
import { normalizePlateInput } from "@/lib/plate";
import {
  MILEAGE_MAX_KM,
  PARTS_SUPPLY,
  TIMING_CHOICES,
  quoteTimingFor,
  type PartsSupply,
  type QuoteDetails,
  type TimingChoice,
} from "@/lib/quote-details";
import { cn } from "@/lib/utils";
import {
  CLEAN_SCREEN_HEADING,
  CleanScreen,
  type CleanScreenHandle,
  type CleanScreenCloseReason,
} from "./clean-screen";

type ContactCopy = (typeof moduloPedidoContent)["taller"]["contact"];
type SentCopy = (typeof moduloPedidoContent)["taller"]["sent"];

/** Por qué se cerró la pantalla limpia (ver `CleanScreenCloseReason`). */
export type RequestFlowCloseReason = CleanScreenCloseReason;

/** Campo del contacto que el padre encontró inválido al intentar enviar. */
export type ContactField = "whatsapp" | "patente" | "consent";

export type RequestFlowSubmitResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly invalid?: ContactField };

/**
 * Lo que la persona carga en el contacto vive en `ModuloForm` (lo usa su
 * envío, el lookup de la patente y su validación): acá llega controlado.
 */
/**
 * Fotos del problema, controladas en `ModuloForm` (`useQuotePhotos`): suben
 * solas apenas se eligen, nunca esperan al submit.
 */
type PhotosState = {
  readonly list: readonly QuotePhoto[];
  readonly onAddFiles: (files: readonly File[]) => void;
  readonly onRemove: (localId: string) => void;
  /** Mientras haya alguna subiendo, el submit queda deshabilitado. */
  readonly uploading: boolean;
};

type ContactState = {
  readonly whatsapp: string;
  readonly onWhatsappChange: (value: string) => void;
  readonly onWhatsappBlur: () => void;
  readonly patente: string;
  readonly onPatenteChange: (value: string) => void;
  readonly onPatenteBlur: () => void;
  /** Lookup de la patente en clasific.ar (lo dispara `onPatenteBlur`). */
  readonly plateCheck: PlateCheck;
  readonly consent: boolean;
  readonly onConsentChange: (value: boolean) => void;
  readonly errors: Partial<Record<ContactField, string>>;
};

type RequestFlowOverlayProps = {
  /** Rect de la barra del hero al tocar "Pedir presupuestos" (el "First" del FLIP). */
  readonly from: DOMRect;
  /** Rect actual de la barra del hero (vuelta y resize). */
  readonly getOriginRect: () => DOMRect | null;
  readonly idPrefix: string;
  readonly copy: RequestFlowContent;
  readonly contactCopy: ContactCopy;
  readonly barLabels: { readonly problema: string; readonly zona: string };
  readonly problema: string;
  readonly zona: string;
  readonly contact: ContactState;
  readonly photos: PhotosState;
  /** Links a `/terminos` y `/privacidad` del consentimiento (server, con `key`). */
  readonly consentLinks: { readonly terms: React.ReactNode; readonly privacy: React.ReactNode };
  readonly submitting: boolean;
  readonly errorMessage: string | null;
  /** Valida el contacto y manda el pedido con los detalles. */
  readonly onSubmit: (details: QuoteDetails) => Promise<RequestFlowSubmitResult>;
  /** Terminó la animación de cierre. */
  readonly onClosed: (reason: RequestFlowCloseReason) => void;

  // ── Confirmación (después de enviar) ──
  readonly sentCopy: SentCopy;
  /** Código público que devolvió el envío (`AL-1042`); sin él, la oración no va. */
  readonly publicCode: string | null;
  /** Ícono del enviado (server, con `key`). */
  readonly sentIcon: React.ReactNode;
  /** Bloque de la app (`ModuloAppPromo`, server, con `key`): se monta recién al enviar. */
  readonly appPromo: React.ReactNode;
  /** Contenedor de la confirmación: `ModuloForm` mide ahí la vista del bloque y del QR. */
  readonly successRef: React.RefObject<HTMLDivElement | null>;
  /** La confirmación ya está en pantalla. */
  readonly onSuccessShown: () => void;
};

/**
 * Paso final del pedido de Taller (Home y `/pedido`). Al tocar "Pedir
 * presupuestos" se abre la pantalla limpia (`CleanScreen`: la barra sube como
 * resumen, sin inputs, así la zona elegida en Google Places no se puede
 * romper acá) con el resto del pedido.
 *
 * Campos (los del pedido de la app): para cuándo ("Sin apuro" no manda
 * `timing`, ver `TIMING_CHOICES`), quién pone los repuestos, fotos,
 * kilometraje, patente, WhatsApp y el consentimiento. El envío lo hace
 * `ModuloForm` (`onSubmit`); al registrarse, la confirmación aparece en la
 * misma capa (código del pedido, qué pasa después y el bloque de la app).
 * "Volver al inicio", la X o Esc cierran y `ModuloForm` deja el módulo vacío.
 */
export function RequestFlowOverlay({
  from,
  getOriginRect,
  idPrefix,
  copy,
  contactCopy,
  barLabels,
  problema,
  zona,
  contact,
  photos,
  consentLinks,
  submitting,
  errorMessage,
  onSubmit,
  onClosed,
  sentCopy,
  publicCode,
  sentIcon,
  appPromo,
  successRef,
  onSuccessShown,
}: RequestFlowOverlayProps) {
  const ids = {
    heading: `${idPrefix}-final-titulo`,
    success: `${idPrefix}-final-enviado`,
    timing: `${idPrefix}-final-cuando`,
    parts: `${idPrefix}-final-repuestos`,
    mileage: `${idPrefix}-final-km`,
    patente: `${idPrefix}-final-patente`,
    whatsapp: `${idPrefix}-final-whatsapp`,
    consent: `${idPrefix}-final-consentimiento`,
  };

  const screenRef = useRef<CleanScreenHandle>(null);
  const fieldRefs = {
    whatsapp: useRef<HTMLInputElement>(null),
    patente: useRef<HTMLInputElement>(null),
    consent: useRef<HTMLInputElement>(null),
  };

  // Defaults: esta semana y que los ponga el taller.
  const [timing, setTiming] = useState<TimingChoice>(TIMING_CHOICES.thisWeek);
  const [partsSupply, setPartsSupply] = useState<PartsSupply>(PARTS_SUPPLY.workshop);
  const [mileage, setMileage] = useState("");

  function onMileageChange(raw: string) {
    const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    // Pasado el tope del backend, el tecleo no entra.
    if (digits && Number(digits) > MILEAGE_MAX_KM) return;
    setMileage(digits);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !screenRef.current?.canSubmit() || photos.uploading) return;
    const quoteTiming = quoteTimingFor(timing);
    const details: QuoteDetails = {
      ...(quoteTiming ? { timing: quoteTiming } : {}),
      partsSupply,
      ...(mileage ? { mileageKm: Number(mileage) } : {}),
    };
    const result = await onSubmit(details);
    if (result.ok) {
      screenRef.current?.showSuccess();
      return;
    }
    if (result.invalid) fieldRefs[result.invalid].current?.focus();
  }

  const { errors, plateCheck } = contact;
  // Estado del lookup, solo si es de la patente que está escrita ahora.
  const plateNow =
    plateCheck.kind !== "idle" && plateCheck.plate === contact.patente ? plateCheck : null;
  const plateStatus: FieldStatus = errors.patente
    ? "invalid"
    : plateNow?.kind === "validating"
      ? "validating"
      : plateNow?.kind === "valid"
        ? "valid"
        : plateNow?.kind === "unverified"
          ? "notice"
          : "idle";
  const describedBy = (...list: (string | false | null | undefined)[]) =>
    list.filter(Boolean).join(" ") || undefined;
  const label = "text-label font-semibold text-fg";

  return (
    <CleanScreen
      from={from}
      getOriginRect={getOriginRect}
      labels={{ close: copy.close, change: copy.change, summaryLabel: copy.summaryLabel }}
      summary={[
        { label: barLabels.problema, value: problema },
        { label: barLabels.zona, value: zona },
      ]}
      busy={submitting}
      onClosed={onClosed}
      onSuccessShown={onSuccessShown}
      handleRef={screenRef}
      sent={
        <div ref={successRef} className="flex flex-col gap-7">
          {/* La confirmación es la región de estado; el foco va a su título. */}
          <div data-success className="flex flex-col items-start gap-5">
            <div role="status" className="flex flex-col items-start gap-4">
              {sentIcon}
              <div>
                <h2
                  id={ids.success}
                  {...CLEAN_SCREEN_HEADING}
                  tabIndex={-1}
                  className="font-display text-2xl leading-tight font-bold text-fg outline-none md:text-3xl"
                >
                  {copy.success.title}
                </h2>
                <p className="mt-2 text-base text-fg-muted">
                  {/* Solo el código real que devolvió el envío; sin él, no va. */}
                  {publicCode ? (
                    <>
                      {sentCopy.code.before}
                      <strong className="font-semibold text-fg tabular-nums">
                        {sentCopy.code.prefix}
                        {publicCode}
                      </strong>
                      {sentCopy.code.after}
                    </>
                  ) : null}
                  {sentCopy.body}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              size="56"
              onClick={() => screenRef.current?.close()}
              className="max-md:w-full"
            >
              {copy.success.back}
            </Button>
          </div>
          {/* `overflow-clip` (PRODUCT.md): recorta las esquinas del bloque
              de la app sin crear un contenedor de scroll. */}
          <div data-success className="overflow-clip rounded-panel border border-control-line">
            {appPromo}
          </div>
        </div>
      }
      form={
        <form
          noValidate
          onSubmit={submit}
          aria-labelledby={ids.heading}
          className="flex flex-col gap-7"
        >
          <div data-stagger>
            <h2
              id={ids.heading}
              {...CLEAN_SCREEN_HEADING}
              tabIndex={-1}
              className="font-display text-xl font-bold text-fg outline-none md:text-2xl"
            >
              {copy.title}
            </h2>
            <p className="mt-1 text-base text-fg-muted">{copy.subtitle}</p>
          </div>

          {/* ¿Para cuándo? */}
          <fieldset data-stagger className="min-w-0">
            <legend className={cn(label, "mb-2.5")}>{copy.timing.legend}</legend>
            <div className="flex flex-wrap gap-2">
              {copy.timing.options.map((option) => {
                const checked = timing === option.id;
                return (
                  <label
                    key={option.id}
                    className={cn(
                      chipVariants({ selected: checked, interactive: true, size: "44" }),
                      "cursor-pointer outline-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                    )}
                  >
                    <input
                      type="radio"
                      name={ids.timing}
                      value={option.id}
                      checked={checked}
                      onChange={() => setTiming(option.id)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* ¿Y los repuestos? */}
          <fieldset data-stagger className="min-w-0" aria-describedby={`${ids.parts}-sub`}>
            <legend className={label}>{copy.parts.legend}</legend>
            <p id={`${ids.parts}-sub`} className="mt-0.5 mb-2.5 text-label text-fg-muted">
              {copy.parts.subtitle}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {copy.parts.options.map((option) => {
                const checked = partsSupply === option.id;
                return (
                  <label
                    key={option.id}
                    className={cn(
                      "flex min-h-11 cursor-pointer flex-col gap-0.5 rounded-card border px-4 py-3 transition-colors motion-reduce:transition-none",
                      "outline-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                      checked ? "border-action bg-brand-50" : "border-control-line bg-card hover:border-fg-subtle",
                    )}
                  >
                    <input
                      type="radio"
                      name={ids.parts}
                      value={option.id}
                      checked={checked}
                      onChange={() => setPartsSupply(option.id)}
                      className="sr-only"
                    />
                    <span className="text-control font-semibold text-fg">{option.label}</span>
                    <span className="text-label text-fg-muted">{option.detail}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div data-stagger>
            <PhotoUpload
              copy={contactCopy.fotos}
              photos={photos.list}
              onAddFiles={photos.onAddFiles}
              onRemove={photos.onRemove}
            />
          </div>

          <div data-stagger className="grid gap-5 md:grid-cols-2">
            {/* Kilometraje: entero, con separador de miles de es-AR. */}
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor={ids.mileage} className={label}>
                {copy.mileage.label} <span className="font-normal text-fg-muted">{copy.mileage.optional}</span>
              </label>
              <div className="relative">
                <input
                  id={ids.mileage}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={mileage ? Number(mileage).toLocaleString("es-AR") : ""}
                  onChange={(event) => onMileageChange(event.target.value)}
                  placeholder={copy.mileage.placeholder}
                  aria-describedby={`${ids.mileage}-suffix`}
                  className={cn(pillInputVariants({ size: "56" }), "pr-14 tabular-nums")}
                />
                <span
                  id={`${ids.mileage}-suffix`}
                  className="pointer-events-none absolute inset-y-0 right-5 flex items-center text-base text-fg-muted"
                >
                  {copy.mileage.suffix}
                </span>
              </div>
            </div>

            {/* Patente: obligatoria; al salir del campo se valida en
                clasific.ar (lo dispara `ModuloForm`; ese lookup nunca bloquea). */}
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor={ids.patente} className={label}>
                {contactCopy.patente.label}
              </label>
              <div className="relative">
                <input
                  id={ids.patente}
                  ref={fieldRefs.patente}
                  type="text"
                  required
                  value={contact.patente}
                  onChange={(event) => contact.onPatenteChange(normalizePlateInput(event.target.value))}
                  onBlur={contact.onPatenteBlur}
                  placeholder={contactCopy.patente.placeholder}
                  maxLength={9}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-invalid={errors.patente ? true : undefined}
                  aria-busy={plateStatus === "validating" || undefined}
                  aria-describedby={describedBy(
                    `${ids.patente}-hint`,
                    `${ids.patente}-status`,
                    errors.patente && `${ids.patente}-error`,
                  )}
                  className={cn(
                    pillInputVariants({ size: "56" }),
                    FIELD_STATUS_PADDING,
                    "tracking-wide uppercase placeholder:normal-case",
                  )}
                />
                <FieldStatusIcon status={plateStatus} />
              </div>
              {errors.patente ? (
                <p id={`${ids.patente}-error`} className="px-5 text-label font-medium text-status-alert">
                  {errors.patente}
                </p>
              ) : null}
              {/* Siempre en el DOM: "Validando…" y "Patente validada" solo se
                  leen (el ícono ya lo muestra); "No pudimos validarla…" también se ve. */}
              <p
                id={`${ids.patente}-status`}
                aria-live="polite"
                className={cn(plateNow?.kind === "unverified" ? "px-5 text-label text-fg-muted" : "sr-only")}
              >
                {plateNow ? contactCopy.patente.status[plateNow.kind] : null}
              </p>
              <p id={`${ids.patente}-hint`} className="px-5 text-label text-fg-muted">
                {contactCopy.patente.hint}
              </p>
            </div>
          </div>

          {/* WhatsApp: el mismo control que el paso de `/pedido` (+54 fijo). */}
          <div data-stagger className="flex flex-col gap-1.5">
            <label htmlFor={ids.whatsapp} className={label}>
              {copy.phone.label}
            </label>
            <div
              className={cn(
                "flex h-14 overflow-clip rounded-full border bg-card transition-colors motion-reduce:transition-none",
                "outline-brand has-focus-visible:border-action has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                errors.whatsapp ? "border-status-alert" : "border-control-line-strong hover:border-fg-muted",
              )}
            >
              <span
                id={`${ids.whatsapp}-prefix`}
                className="flex shrink-0 items-center border-r border-control-line bg-card-muted pr-3 pl-5 text-base text-fg-muted"
              >
                <span aria-hidden="true">{contactCopy.whatsapp.prefix}</span>
                <span className="sr-only">{contactCopy.whatsapp.prefixLabel}</span>
              </span>
              <WhatsappInput
                id={ids.whatsapp}
                ref={fieldRefs.whatsapp}
                autoComplete="tel-national"
                required
                value={contact.whatsapp}
                onValueChange={contact.onWhatsappChange}
                onBlur={contact.onWhatsappBlur}
                placeholder={contactCopy.whatsapp.placeholder}
                aria-invalid={errors.whatsapp ? true : undefined}
                aria-describedby={describedBy(
                  `${ids.whatsapp}-prefix`,
                  `${ids.whatsapp}-hint`,
                  errors.whatsapp && `${ids.whatsapp}-error`,
                )}
                className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent py-0 pl-3 text-base text-fg placeholder:text-fg-subtle"
              />
            </div>
            <p id={`${ids.whatsapp}-hint`} className="px-5 text-label text-fg-muted">
              {copy.phone.hint}
            </p>
            {errors.whatsapp ? (
              <p id={`${ids.whatsapp}-error`} className="px-5 text-label font-medium text-status-alert">
                {errors.whatsapp}
              </p>
            ) : null}
          </div>

          {/* Consentimiento: el mismo del paso de `/pedido` (checkbox nativo
              desmarcado y obligatorio; todo el renglón es el label). */}
          <div data-stagger className="flex flex-col gap-1">
            <label
              htmlFor={ids.consent}
              className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-fg-muted"
            >
              <input
                id={ids.consent}
                ref={fieldRefs.consent}
                type="checkbox"
                checked={contact.consent}
                onChange={(event) => contact.onConsentChange(event.target.checked)}
                required
                aria-invalid={errors.consent ? true : undefined}
                aria-describedby={errors.consent ? `${ids.consent}-error` : undefined}
                className="mt-0.5 size-5 shrink-0 cursor-pointer accent-action"
              />
              <span>
                {contactCopy.consent.prefix}
                {consentLinks.terms}
                {contactCopy.consent.middle}
                {consentLinks.privacy}
                {contactCopy.consent.suffix}
              </span>
            </label>
            {errors.consent ? (
              <p id={`${ids.consent}-error`} className="pl-8 text-label font-medium text-status-alert">
                {errors.consent}
              </p>
            ) : null}
          </div>

          {/* Siempre en el DOM (vacía en reposo) para que el error se anuncie. */}
          <div aria-live="assertive">
            {errorMessage ? (
              <p className="text-sm font-medium text-status-alert">{errorMessage}</p>
            ) : null}
          </div>

          <div data-stagger className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <p className="text-label text-fg-muted">{contactCopy.note}</p>
            <Button
              type="submit"
              variant="primary"
              size="56"
              className="max-md:w-full md:shrink-0"
              disabled={submitting || photos.uploading}
              aria-busy={submitting || undefined}
            >
              {submitting ? contactCopy.submitting : contactCopy.submit}
            </Button>
          </div>
        </form>
      }
    />
  );
}
