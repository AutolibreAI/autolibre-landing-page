"use client";

import dynamic from "next/dynamic";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, ButtonAnchor } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PillInput } from "@/components/ui/pill-input";
import { PillSelect } from "@/components/ui/pill-select";
import { WhatsappInput } from "@/components/ui/whatsapp-input";
import {
  ANALYTICS_EVENTS,
  LEAD_SOURCES,
  QUOTE_FLOWS,
  QUOTE_MODULE_PLACEMENTS,
  type LeadSource,
  type QuoteModulePlacement,
  type QuoteTab,
} from "@/lib/analytics/events";
import { createMetaEventId } from "@/lib/analytics/meta-pixel";
import { getPostHogIds } from "@/lib/analytics/posthog";
import { track } from "@/lib/analytics/track";
import {
  formatAmountInput,
  isValidAge,
  isValidAmount,
  isValidConsultaEmail,
  normalizeAgeInput,
  normalizeAmountInput,
  normalizeConsultaEmail as normalizeEmail,
  normalizePostalCodeInput,
  postalCodeDigits,
} from "@/lib/consulta-fields";
import type { InquiryKind, InquiryRequest } from "@/lib/consulta-inquiry";
import type { ConsultaContent, ConsultaField } from "@/lib/content/modulo-pedido";
import { whatsappErrorMessage } from "@/lib/content/whatsapp-errors";
import { formatCuit, isValidCuit, normalizeCuitInput } from "@/lib/cuit";
import { parseArWhatsapp } from "@/lib/phone";
import { isValidPlate, normalizePlateInput } from "@/lib/plate";
import { cn } from "@/lib/utils";
import {
  CLEAN_SCREEN_HEADING,
  type CleanScreenHandle,
  type CleanScreenCloseReason,
} from "./clean-screen";

/**
 * La pantalla limpia solo se monta después del botón de la barra: va en su
 * propio chunk (el mismo que usa Taller) y no se descarga al cargar la
 * página. `markStarted` la precarga con la primera interacción. `ssr: false`:
 * es un portal que aparece por acción de la persona, nada indexable.
 */
const loadCleanScreen = () => import("./clean-screen").then((mod) => mod.CleanScreen);
const CleanScreen = dynamic(loadCleanScreen, { ssr: false });

type ModuloConsultaFormProps = {
  readonly idPrefix: string;
  readonly tab: QuoteTab;
  readonly placement: QuoteModulePlacement;
  /** A qué endpoint del backend va la consulta (`insurance` / `financing`). */
  readonly kind: InquiryKind;
  /** Copy que necesita la isla. Llega por props desde el server. */
  readonly copy: ConsultaContent;
  /** Link a `/privacidad` del consentimiento y de la nota (server, con `key`). */
  readonly privacyLink: React.ReactNode;
  /**
   * `https://wa.me/<número>?text=` (lo arma el server con `ordersWhatsappUrl("")`),
   * para la salida por WhatsApp del error: la isla solo le pega el mensaje,
   * sin empaquetar `siteConfig`.
   */
  readonly whatsappBase: string;
  /** "(se abre en otra pestaña)", para lectores de pantalla. */
  readonly externalHint: string;
  /** Igual que el WhatsApp de Taller: `whatsapp` solo en `/pedido`. */
  readonly leadSource?: LeadSource;
};

type Values = Record<string, string>;

/** Clave del consentimiento en los errores de `/api/consulta` (`INQUIRY_CONSENT_FIELD`). */
const CONSENT_FIELD = "consent";

type SubmitState =
  | { readonly kind: "idle" }
  | { readonly kind: "sending" }
  | { readonly kind: "done"; readonly publicCode: string | null }
  | {
      readonly kind: "error";
      readonly message: string;
      /** Ofrecer la salida por WhatsApp (todo error que no sea de un campo ni el 429). */
      readonly whatsapp: boolean;
    };

/** Normalización mientras se escribe. El email se normaliza al salir del campo. */
function normalize(field: ConsultaField, raw: string): string {
  if (field.kind !== "text") return raw;
  if (field.format === "cuit") return normalizeCuitInput(raw);
  if (field.format === "plate") return normalizePlateInput(raw);
  if (field.format === "postal-code") return normalizePostalCodeInput(raw);
  if (field.format === "age") return normalizeAgeInput(raw);
  if (field.format === "amount") return normalizeAmountInput(raw);
  return raw;
}

function fieldError(field: ConsultaField, raw: string): string | undefined {
  if (field.kind === "whatsapp") {
    // Misma regla y mismos mensajes que el WhatsApp de Taller.
    const phone = parseArWhatsapp(raw);
    return phone.ok ? undefined : whatsappErrorMessage(phone.error, phone.diff);
  }
  const value = raw.trim();
  if (!value) return field.required ? field.error : undefined;
  if (field.kind !== "text") return undefined;
  if (field.format === "cuit" && !isValidCuit(value)) return field.invalid;
  if (field.format === "plate" && !isValidPlate(value)) return field.invalid;
  if (field.format === "postal-code" && !postalCodeDigits(value)) return field.invalid;
  if (field.format === "age" && !isValidAge(value)) return field.invalid;
  if (field.format === "email" && !isValidConsultaEmail(value)) return field.invalid;
  if (field.format === "amount" && !isValidAmount(value)) return field.invalid;
  return undefined;
}

/**
 * Lo que viaja en el mensaje de WhatsApp de la salida de error (y en la barra
 * resumen del paso 2): el texto de la opción elegida, el CUIT con guiones, del
 * código postal sus 4 dígitos (aunque hayan pegado un CPA), el WhatsApp
 * canónico (`+549XXXXXXXXXX`), el email en minúsculas y el monto con su
 * símbolo (`$ 1.500.000`). Un valor vacío (o un monto inválido) devuelve
 * `""`: ese renglón no se arma (el monto es requerido, pero la salida por
 * WhatsApp también aparece tras un 400).
 */
function messageValue(field: ConsultaField, raw: string): string {
  if (field.kind === "whatsapp") {
    const phone = parseArWhatsapp(raw);
    return phone.ok ? `+${phone.canonical}` : "";
  }
  const value = raw.trim();
  if (field.kind === "select") {
    return field.options.find((option) => option.id === value)?.label ?? "";
  }
  if (field.format === "cuit") return formatCuit(value);
  if (field.format === "postal-code") return postalCodeDigits(value) ?? value;
  if (field.format === "email") return normalizeEmail(value);
  if (field.format === "amount") {
    return isValidAmount(value) ? `${field.messagePrefix ?? ""}${normalizeAmountInput(value)}` : "";
  }
  return value;
}

/**
 * Form de las pestañas Seguros y Financiación del módulo de pedido. Isla
 * hoja: el título y la bajada del panel los pone el server (`ModuloPedido`).
 *
 * Dos pasos, como Taller (pedido de producto, 2026-12-04):
 *
 * 1. En la página, una barra con dos campos (`copy.bar`: cobertura + patente
 *    en Seguros, motivo + monto en Financiación) y su botón.
 * 2. El botón (con los dos campos válidos) abre la pantalla limpia
 *    (`CleanScreen`): la barra sube como resumen y debajo van el resto de los
 *    datos de la pestaña, el contacto (WhatsApp con el control de Taller, y
 *    email) y el consentimiento (casilla desmarcada y obligatoria, como la de
 *    Taller pero con su propio texto). "Cambiar" vuelve a la barra con todo
 *    lo cargado.
 *
 * El envío es SOLO por formulario (decisión del 2026-11-27): el submit hace
 * el POST a `/api/consulta` (`submitConsulta`) y espera la respuesta. Con el
 * OK la confirmación aparece en la misma capa, con el número de consulta;
 * "Volver al inicio" deja la barra vacía. Si falla, el error se muestra: el de
 * un campo, en ese campo (con el foco); el resto, arriba del botón, con los
 * datos intactos para reintentar y, como salida, un link al WhatsApp de
 * AutoLibre con la consulta ya armada. Ese link es el único WhatsApp del form.
 * El backend no es idempotente: `sendingRef` corta el doble click/Enter.
 *
 * Medición: `quote_started` en la primera interacción, `quote_step_viewed`
 * (paso 2) al abrir la pantalla limpia, `quote_submitted` (PostHog desde la
 * route; acá el Pixel de Meta con el `eventID` compartido con la Conversions
 * API), `quote_failed` y, en la salida de error, `whatsapp_clicked` con
 * `fallback`. Todos con `tab` y `placement`; nunca viaja el valor de un campo
 * (y los forms van con `ph-no-capture`: tienen nombre, CUIT, WhatsApp y email).
 */
export function ModuloConsultaForm({
  idPrefix,
  tab,
  placement,
  kind,
  copy,
  privacyLink,
  whatsappBase,
  externalHint,
  leadSource,
}: ModuloConsultaFormProps) {
  const { fields, contact } = copy;
  const allFields = [...fields, ...contact];
  const barFields = copy.bar.fields.map((bar) => {
    const field = fields.find((candidate) => candidate.name === bar.name);
    if (!field) throw new Error(`Campo de la barra sin definir: ${bar.name}`);
    return { ...bar, field };
  });
  const barNames = new Set<string>(copy.bar.fields.map((bar) => bar.name));
  // Paso 2: los datos de la pestaña que no están en la barra, y el contacto.
  const restFields = fields.filter((field) => !barNames.has(field.name));
  const stepFields = [...restFields, ...contact];

  const [values, setValues] = useState<Values>({});
  // Consentimiento real: arranca desmarcado.
  const [consent, setConsent] = useState(false);
  const [attempted, setAttempted] = useState({ bar: false, rest: false });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  // Estado del envío y errores de campo que devolvió la route.
  const [submit, setSubmit] = useState<SubmitState>({ kind: "idle" });
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  // Pantalla limpia: la foto de la barra al tocar el botón (el "First" del
  // FLIP); `null` = cerrada.
  const [overlayFrom, setOverlayFrom] = useState<DOMRect | null>(null);
  // POST en vuelo (ref: un doble click o un Enter llegan antes del re-render).
  const sendingRef = useRef(false);

  const screenRef = useRef<CleanScreenHandle>(null);
  const startedRef = useRef(false);
  const step2TrackedRef = useRef(false);
  const barRef = useRef<HTMLDivElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  // Qué enfocar después del próximo render (el campo puede estar deshabilitado antes).
  const focusAfterRenderRef = useRef<string | null>(null);
  // A dónde vuelve el foco al cerrar la capa.
  const focusAfterOverlayRef = useRef<"next" | "first" | null>(null);
  // Dónde dejar el cursor de un campo que se reformatea mientras se escribe (el monto).
  const caretAfterRenderRef = useRef<{ readonly id: string; readonly caret: number } | null>(null);

  const fieldId = (name: string) => `${idPrefix}-${tab}-${name}`;
  const consentId = fieldId("consentimiento");
  const errorId = fieldId("error");
  const headingId = fieldId("paso-2");
  const firstBarId = fieldId(barFields[0].name);
  const valueOf = (name: string) => values[name] ?? "";

  const sending = submit.kind === "sending";

  // Estable: la capa lo usa en su listener de resize.
  const getBarRect = useCallback(() => barRef.current?.getBoundingClientRect() ?? null, []);

  // Foco después de un error de envío: al campo o al mensaje de error.
  useEffect(() => {
    const target = focusAfterRenderRef.current;
    if (!target) return;
    focusAfterRenderRef.current = null;
    document.getElementById(target)?.focus();
  }, [submit, serverErrors]);

  // Foco al cerrar la capa. En un efecto: recién acá la capa ya sacó el
  // `inert` de la página.
  useEffect(() => {
    if (overlayFrom) return;
    const target = focusAfterOverlayRef.current;
    focusAfterOverlayRef.current = null;
    if (target === "next") nextButtonRef.current?.focus({ preventScroll: true });
    if (target === "first") document.getElementById(firstBarId)?.focus({ preventScroll: true });
  }, [overlayFrom, firstBarId]);

  // Después de que React escribió el valor reformateado, antes de pintar
  // (igual que `WhatsappInput`): sin esto el cursor salta al final.
  useLayoutEffect(() => {
    const pending = caretAfterRenderRef.current;
    caretAfterRenderRef.current = null;
    if (!pending) return;
    const input = document.getElementById(pending.id);
    if (!(input instanceof HTMLInputElement) || document.activeElement !== input) return;
    input.setSelectionRange(pending.caret, pending.caret);
  }, [values]);

  /** `quote_started`: primera interacción, una vez por montaje. */
  function markStarted() {
    if (startedRef.current) return;
    startedRef.current = true;
    // Precarga de la pantalla limpia: el chunk baja mientras completa la barra.
    void loadCleanScreen().catch(() => {});
    track(ANALYTICS_EVENTS.quoteStarted, { flow: QUOTE_FLOWS.page, tab, placement });
  }

  /** Saca el error que marcó el server sobre un campo: ya no aplica. */
  function clearServerError(name: string) {
    setServerErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function setValue(name: string, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    clearServerError(name);
  }

  /**
   * El monto se reformatea en cada tecla (`1.500.000`): la regla es
   * `formatAmountInput` (pura); acá se le pasa el cursor y el sentido del
   * borrado, y el cursor vuelve a su lugar después del render.
   */
  function handleAmountChange(field: ConsultaField, event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const current = valueOf(field.name);
    const inputType = (event.nativeEvent as InputEvent).inputType ?? "";
    const deletion = inputType.startsWith("deleteContentBackward")
      ? "backward"
      : inputType.startsWith("deleteContentForward")
        ? "forward"
        : undefined;
    const next = formatAmountInput(input.value, input.selectionStart ?? input.value.length, {
      previous: current,
      deletion,
    });
    if (next.value === current) {
      // Mismo valor (tope de dígitos, o una tecla que no es un número): React
      // no re-renderiza, así que el input se acomoda acá mismo.
      input.value = next.value;
      input.setSelectionRange(next.caret, next.caret);
      return;
    }
    caretAfterRenderRef.current = { id: input.id, caret: next.caret };
    setValue(field.name, next.value);
  }

  function handleTextChange(field: ConsultaField, event: React.ChangeEvent<HTMLInputElement>) {
    if (field.kind === "text" && field.format === "amount") handleAmountChange(field, event);
    else setValue(field.name, normalize(field, event.target.value));
  }

  function handleBlur(field: ConsultaField) {
    setTouched((current) => (current[field.name] ? current : { ...current, [field.name]: true }));
    // El email se normaliza al salir (trim + minúsculas), no mientras se
    // escribe: reescribirlo en cada tecla movería el cursor.
    if (field.kind === "text" && field.format === "email") {
      const normalized = normalizeEmail(valueOf(field.name));
      if (normalized !== valueOf(field.name)) setValue(field.name, normalized);
    }
  }

  /**
   * Error visible de un campo. El del server manda hasta que la persona lo
   * edita; el propio, después del primer intento de su paso o, en el paso 2,
   * después de salir del campo.
   */
  function visibleError(field: ConsultaField, inBar: boolean): string | undefined {
    if (serverErrors[field.name]) return serverErrors[field.name];
    const shown = inBar ? attempted.bar : attempted.rest || touched[field.name];
    return shown ? fieldError(field, valueOf(field.name)) : undefined;
  }

  /**
   * Link al WhatsApp de AutoLibre con la consulta armada, un renglón por
   * campo. Solo para la salida de error: que la consulta no se pierda.
   */
  function whatsappHref(): string {
    const lines = allFields
      .map((field) => ({
        label: (field.kind === "text" ? field.messageLabel : undefined) ?? field.label,
        value: messageValue(field, valueOf(field.name)),
      }))
      .filter((line) => line.value)
      .map((line) => `${line.label}: ${line.value}`);
    return whatsappBase + encodeURIComponent([copy.messageIntro, ...lines].join("\n"));
  }

  /** Paso 1: valida la barra y abre la pantalla limpia. */
  function openFlow(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted((current) => ({ ...current, bar: true }));
    const firstInvalid = barFields.find(
      ({ field }) => serverErrors[field.name] || fieldError(field, valueOf(field.name)),
    );
    if (firstInvalid) {
      document.getElementById(fieldId(firstInvalid.name))?.focus();
      return;
    }
    const barRect = barRef.current?.getBoundingClientRect();
    if (!barRect) return;
    markStarted();
    // Paso 2 del embudo (`quote_step_viewed`), una vez por montaje.
    if (!step2TrackedRef.current) {
      step2TrackedRef.current = true;
      track(ANALYTICS_EVENTS.quoteStepViewed, { flow: QUOTE_FLOWS.page, step: 2, tab, placement });
    }
    // Un error de envío anterior no se arrastra a la capa nueva.
    if (submit.kind === "error") setSubmit({ kind: "idle" });
    setOverlayFrom(barRect);
  }

  /**
   * POST a `/api/consulta`, esperando la respuesta. Manda los valores crudos
   * por nombre de campo: la route revalida, normaliza, mapea los ids de las
   * opciones a los enums del backend y arma el body del contrato
   * (`lib/consulta-inquiry.ts`).
   */
  async function submitConsulta() {
    // El backend no es idempotente: nunca dos POST por doble click o Enter.
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSubmit({ kind: "sending" });
    setServerErrors({});

    // Mismo ID para el evento del Pixel y el de la Conversions API.
    const metaEventId = createMetaEventId();
    const posthogIds = getPostHogIds();
    const request: InquiryRequest = {
      kind,
      values: Object.fromEntries(allFields.map((field) => [field.name, valueOf(field.name)])),
      consent,
      // Solo medición (los consume la route; al backend no llegan).
      placement,
      metaEventId,
      posthogDistinctId: posthogIds?.distinctId,
      posthogSessionId: posthogIds?.sessionId,
    };

    let response: Response | null = null;
    let data: { publicCode?: unknown; error?: unknown; field?: unknown } | null = null;
    try {
      response = await fetch("/api/consulta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      data = await response.json().catch(() => null);
    } catch {
      response = null;
    }
    sendingRef.current = false;

    if (response?.ok) {
      // Meta, con el `eventID` de la Conversions API (`Lead` en `/pedido`,
      // `Contact` en el Home: lo decide el catálogo). En PostHog
      // `quote_submitted` lo manda la route.
      track(
        ANALYTICS_EVENTS.quoteSubmitted,
        {
          flow: QUOTE_FLOWS.page,
          tab,
          placement,
          ...(placement === QUOTE_MODULE_PLACEMENTS.pedido
            ? { lead_source: LEAD_SOURCES.form }
            : {}),
        },
        { metaEventId },
      );
      setSubmit({
        kind: "done",
        publicCode:
          typeof data?.publicCode === "string" && data.publicCode.trim()
            ? data.publicCode.trim()
            : null,
      });
      screenRef.current?.showSuccess();
      return;
    }

    track(ANALYTICS_EVENTS.quoteFailed, {
      flow: QUOTE_FLOWS.page,
      tab,
      placement,
      ...(response ? { reason: "server", status: response.status } : { reason: "network" }),
    });

    // El texto que manda la route siempre es propio y en español (nunca el
    // del backend).
    const routeMessage = typeof data?.error === "string" && data.error ? data.error : null;
    const routeField = typeof data?.field === "string" ? data.field : null;

    // 400 atribuible a un campo del paso 2: se marca el campo y el foco va ahí.
    if (response?.status === 400 && routeField && routeMessage) {
      if (routeField === CONSENT_FIELD || stepFields.some((f) => f.name === routeField)) {
        setServerErrors({ [routeField]: routeMessage });
        focusAfterRenderRef.current =
          routeField === CONSENT_FIELD ? consentId : fieldId(routeField);
        setSubmit({ kind: "idle" });
        return;
      }
      // Un campo de la barra: acá no tiene input. El mensaje va arriba del
      // botón y queda marcado en la barra para cuando la persona toque
      // "Cambiar".
      if (barNames.has(routeField)) {
        setServerErrors({ [routeField]: routeMessage });
        focusAfterRenderRef.current = errorId;
        setSubmit({ kind: "error", message: routeMessage, whatsapp: false });
        return;
      }
    }

    focusAfterRenderRef.current = errorId;
    if (response?.status === 429) {
      setSubmit({
        kind: "error",
        message: routeMessage ?? copy.errors.rateLimited,
        whatsapp: false,
      });
    } else if (response?.status === 400) {
      setSubmit({ kind: "error", message: routeMessage ?? copy.errors.rejected, whatsapp: true });
    } else {
      // 5xx, 503 o sin red: mensaje propio, reintento y salida por WhatsApp.
      setSubmit({ kind: "error", message: copy.errors.failed, whatsapp: true });
    }
  }

  /** Paso 2: valida el resto y, si está todo bien, envía. */
  function onSubmitStep(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sendingRef.current || !screenRef.current?.canSubmit()) return;
    setAttempted((current) => ({ ...current, rest: true }));
    const firstInvalid = stepFields.find((field) => fieldError(field, valueOf(field.name)));
    if (firstInvalid) {
      document.getElementById(fieldId(firstInvalid.name))?.focus();
      return;
    }
    if (!consent) {
      document.getElementById(consentId)?.focus();
      return;
    }
    void submitConsulta();
  }

  /** Vuelve todo a cero: la barra vacía, como recién llegada la página. */
  function reset() {
    setValues({});
    setConsent(false);
    setAttempted({ bar: false, rest: false });
    setTouched({});
    setServerErrors({});
    setSubmit({ kind: "idle" });
  }

  function onOverlayClosed(reason: CleanScreenCloseReason) {
    // Después de enviar: barra vacía para otra consulta.
    if (reason === "done") reset();
    focusAfterOverlayRef.current = reason === "close" ? "next" : "first";
    setOverlayFrom(null);
  }

  const requiredMark = (
    <span className="text-brand-hover" aria-hidden="true">
      {" "}
      *
    </span>
  );

  /** Un campo del paso 2, en píldora (mismo armado que el form de antes). */
  function renderField(field: ConsultaField) {
    const id = fieldId(field.name);
    const value = valueOf(field.name);
    const error = visibleError(field, false);

    if (field.kind === "whatsapp") {
      const describedBy = [
        `${id}-prefix`,
        field.hint ? `${id}-hint` : null,
        error ? `${id}-error` : null,
      ]
        .filter(Boolean)
        .join(" ");
      // El mismo control que el paso final de Taller (`RequestFlowOverlay`):
      // `+54` fijo y `WhatsappInput`, que formatea mientras se escribe.
      return (
        <div key={field.name} className="flex flex-col gap-1.5">
          <label htmlFor={id} className="text-label font-semibold text-fg">
            {field.label}
            {requiredMark}
          </label>
          <div
            className={cn(
              "flex h-13 overflow-clip rounded-full border bg-card transition-colors motion-reduce:transition-none",
              "outline-brand has-focus-visible:border-action has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
              error ? "border-status-alert" : "border-control-line-strong hover:border-fg-muted",
            )}
          >
            <span
              id={`${id}-prefix`}
              className="flex shrink-0 items-center border-r border-control-line bg-card-muted pr-3 pl-5 text-base text-fg-muted"
            >
              <span aria-hidden="true">{field.prefix}</span>
              <span className="sr-only">{field.prefixLabel}</span>
            </span>
            <WhatsappInput
              id={id}
              name={field.name}
              // `tel-national`, como Taller: el `+54` ya está fijo delante.
              autoComplete="tel-national"
              required
              value={value}
              onValueChange={(next) => setValue(field.name, next)}
              onBlur={() => handleBlur(field)}
              placeholder={field.placeholder}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
              className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent py-0 pl-3 text-base text-fg placeholder:text-fg-subtle"
            />
          </div>
          {field.hint ? (
            <p id={`${id}-hint`} className="px-5 text-label text-fg-muted">
              {field.hint}
            </p>
          ) : null}
          {error ? (
            <p id={`${id}-error`} className="px-5 text-label font-medium text-status-alert">
              {error}
            </p>
          ) : null}
        </div>
      );
    }

    const label = field.optional ? (
      <>
        {field.label} <span className="font-normal text-fg-muted">{field.optional}</span>
      </>
    ) : (
      field.label
    );

    if (field.kind === "select") {
      return (
        <PillSelect
          key={field.name}
          id={id}
          name={field.name}
          label={label}
          size="52"
          required={field.required}
          autoComplete={field.autoComplete}
          hint={field.hint}
          error={error}
          value={value}
          onChange={(event) => setValue(field.name, event.target.value)}
          onBlur={() => handleBlur(field)}
        >
          <option value="">{field.placeholder}</option>
          {field.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </PillSelect>
      );
    }

    return (
      <PillInput
        key={field.name}
        id={id}
        name={field.name}
        type={field.format === "email" ? "email" : "text"}
        label={label}
        size="52"
        required={field.required}
        autoComplete={field.autoComplete}
        inputMode={field.inputMode}
        // Un email no se autocorrige ni se capitaliza.
        autoCapitalize={field.format === "email" ? "none" : undefined}
        spellCheck={field.format === "email" ? false : undefined}
        placeholder={field.placeholder}
        hint={field.hint}
        error={error}
        value={value}
        onChange={(event) => handleTextChange(field, event)}
        onBlur={() => handleBlur(field)}
      />
    );
  }

  // ── Paso 1: la barra ───────────────────────────────────────────────────

  const barErrors = barFields
    .map(({ name, field }) => ({ name, error: visibleError(field, true) }))
    .filter((item): item is { name: string; error: string } => Boolean(item.error));
  // Celda de un campo dentro de la barra (mismo armado que la de Taller): el
  // anillo de foco va en la celda; hacia adentro, porque en celular la
  // tarjeta recorta lo que sale de sus bordes redondeados.
  const cell =
    "flex min-w-0 flex-col outline-brand focus-within:outline-2 focus-within:-outline-offset-2 md:rounded-full";
  const barInput =
    "h-8 w-full border-0 bg-transparent p-0 text-base text-fg outline-none placeholder:text-fg-subtle md:h-7";
  const cellLayout = [
    "border-b border-card-line px-4.5 pt-3 pb-2.5 md:min-w-0 md:flex-8 md:self-stretch md:justify-center md:border-b-0 md:py-0 md:pr-4 md:pl-7",
    "px-4.5 pt-3 pb-2.5 md:min-w-0 md:flex-5 md:self-stretch md:justify-center md:py-0 md:pr-4 md:pl-6",
  ];

  function renderBarControl({ name, field }: (typeof barFields)[number]) {
    const id = fieldId(name);
    const value = valueOf(name);
    const error = visibleError(field, true);
    const common = {
      id,
      name,
      required: field.required,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${id}-error` : undefined,
    } as const;

    if (field.kind === "select") {
      return (
        <div className="relative">
          <select
            {...common}
            value={value}
            autoComplete={field.autoComplete}
            onChange={(event) => setValue(name, event.target.value)}
            // Flecha propia (el ícono de abajo): igual en todos los navegadores.
            className={cn(
              barInput,
              "cursor-pointer appearance-none truncate pr-7",
              value === "" && "text-fg-subtle",
            )}
          >
            <option value="">{field.placeholder}</option>
            {field.options.map((option) => (
              <option key={option.id} value={option.id} className="text-fg">
                {option.label}
              </option>
            ))}
          </select>
          <Icon
            name="chevron-down"
            size={20}
            strokeWidth={1.8}
            className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2 text-fg-muted"
          />
        </div>
      );
    }

    if (field.kind === "text") {
      return (
        <input
          {...common}
          type="text"
          value={value}
          onChange={(event) => handleTextChange(field, event)}
          placeholder={field.placeholder}
          autoComplete={field.autoComplete ?? "off"}
          inputMode={field.inputMode}
          {...(field.format === "plate"
            ? { maxLength: 9, autoCapitalize: "characters", spellCheck: false }
            : {})}
          className={cn(
            barInput,
            field.format === "plate" && "tracking-wide uppercase placeholder:normal-case",
            field.format === "amount" && "tabular-nums",
          )}
        />
      );
    }

    // La barra no lleva el WhatsApp (va en el paso 2).
    return null;
  }

  // ── Paso 2: la pantalla limpia ─────────────────────────────────────────

  const consentError =
    serverErrors[CONSENT_FIELD] ??
    (attempted.rest && !consent ? copy.consent.error : undefined);

  function renderStep() {
    return (
      <form
        noValidate
        onSubmit={onSubmitStep}
        aria-labelledby={headingId}
        aria-busy={sending || undefined}
        className="ph-no-capture flex flex-col gap-7"
      >
        <div data-stagger>
          <h2
            id={headingId}
            {...CLEAN_SCREEN_HEADING}
            tabIndex={-1}
            className="font-display text-xl font-bold text-fg outline-none md:text-2xl"
          >
            {copy.flow.title}
          </h2>
          <p className="mt-1 text-base text-fg-muted">{copy.flow.subtitle}</p>
        </div>

        {/* Durante el envío los campos no se editan: lo que se manda es lo que
            se ve. `fieldset disabled` los deshabilita a todos de una. */}
        <fieldset disabled={sending} className="m-0 flex min-w-0 flex-col gap-7 border-0 p-0">
          <div data-stagger className="grid gap-4 md:grid-cols-2">
            {restFields.map(renderField)}
          </div>
          <div data-stagger className="grid gap-4 md:grid-cols-2">
            {contact.map(renderField)}
          </div>

          {/* Consentimiento: checkbox nativo desmarcado y obligatorio; todo el
              renglón es el label (mismo armado que el de Taller). */}
          <div data-stagger className="flex flex-col gap-1">
            <label
              htmlFor={consentId}
              className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-fg-muted"
            >
              <input
                id={consentId}
                type="checkbox"
                checked={consent}
                onChange={(event) => {
                  setConsent(event.target.checked);
                  clearServerError(CONSENT_FIELD);
                }}
                required
                aria-invalid={consentError ? true : undefined}
                aria-describedby={consentError ? `${consentId}-error` : undefined}
                className="mt-0.5 size-5 shrink-0 cursor-pointer accent-action"
              />
              <span>
                {copy.consent.prefix}
                {privacyLink}
                {copy.consent.suffix}
              </span>
            </label>
            {consentError ? (
              <p id={`${consentId}-error`} className="pl-8 text-label font-medium text-status-alert">
                {consentError}
              </p>
            ) : null}
          </div>
        </fieldset>

        {/* Error de envío. Siempre en el DOM (vacío en reposo) para que el
            error se anuncie al aparecer; `sr-only` en reposo lo saca del flujo
            y no suma un hueco al `gap`. */}
        <div aria-live="assertive" className={submit.kind === "error" ? undefined : "sr-only"}>
          {submit.kind === "error" ? (
            <div className="flex flex-col items-start gap-3 rounded-card border border-status-alert bg-card p-4">
              <p
                id={errorId}
                tabIndex={-1}
                className="text-base font-medium text-status-alert outline-none"
              >
                {submit.message}
              </p>
              {/* El único WhatsApp del form: la salida para que la consulta no se pierda. */}
              {submit.whatsapp ? (
                <>
                  <p className="text-label text-fg-muted">{copy.errors.whatsappPrompt}</p>
                  <ButtonAnchor
                    href={whatsappHref()}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="whatsapp"
                    size="44"
                    className="max-sm:w-full"
                    onClick={() =>
                      track(ANALYTICS_EVENTS.whatsappClicked, {
                        placement,
                        tab,
                        lead_source: leadSource,
                        fallback: true,
                      })
                    }
                  >
                    <Icon name="whatsapp" size={20} strokeWidth={1.8} />
                    {copy.errors.whatsappLabel}
                    <span className="sr-only"> {externalHint}</span>
                  </ButtonAnchor>
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        <div
          data-stagger
          className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-5"
        >
          <p className="text-label text-fg-muted">
            {copy.note.prefix}
            {privacyLink}
            {copy.note.suffix}
          </p>
          <Button
            type="submit"
            variant="primary"
            size="56"
            className="max-md:w-full md:shrink-0"
            disabled={sending}
            aria-busy={sending || undefined}
          >
            {sending ? copy.submitting : submit.kind === "error" ? copy.retry : copy.submit}
          </Button>
        </div>

        {/* Aviso del envío para lectores de pantalla (el botón ya lo dice a la vista). */}
        <p role="status" className="sr-only">
          {sending ? copy.submitting : ""}
        </p>
      </form>
    );
  }

  function renderSent() {
    const publicCode = submit.kind === "done" ? submit.publicCode : null;
    return (
      <div data-success className="flex flex-col items-start gap-5">
        {/* La confirmación es la región de estado; el foco va a su título. */}
        <div role="status">
          <h2
            {...CLEAN_SCREEN_HEADING}
            tabIndex={-1}
            className="font-display text-2xl leading-tight font-bold text-fg outline-none md:text-3xl"
          >
            {copy.success.title}
          </h2>
          {/* Número de consulta: solo si el backend lo devolvió. */}
          {publicCode ? (
            <p className="mt-2 text-base text-fg-muted">
              {copy.success.code.before}
              <strong className="font-semibold text-fg tabular-nums">{publicCode}</strong>
              {copy.success.code.after}
            </p>
          ) : null}
          <p className="mt-1 text-base text-fg-muted">{copy.success.body}</p>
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
    );
  }

  return (
    <>
      <form
        noValidate
        onSubmit={openFlow}
        onFocusCapture={markStarted}
        className="ph-no-capture"
      >
        <div
          ref={barRef}
          className={cn(
            "flex flex-col overflow-hidden rounded-panel border bg-card",
            "md:h-18 md:flex-row md:items-center md:overflow-visible md:rounded-full md:pr-2",
            barErrors.length > 0 ? "border-status-alert" : "border-control-line-strong",
          )}
        >
          {barFields.map((bar, index) => (
            <Fragment key={bar.name}>
              {index > 0 ? (
                <span aria-hidden="true" className="hidden h-9 w-px shrink-0 bg-control-line md:block" />
              ) : null}
              <div className={cn(cell, cellLayout[index])}>
                <label htmlFor={fieldId(bar.name)} className="text-xs font-semibold text-fg">
                  {bar.label}
                </label>
                {renderBarControl(bar)}
              </div>
            </Fragment>
          ))}
          <Button
            ref={nextButtonRef}
            type="submit"
            variant="primary"
            size="56"
            className="mx-2 mb-2 h-13 shrink-0 rounded-card md:m-0 md:h-14 md:rounded-full"
          >
            {copy.bar.next}
          </Button>
        </div>
        {barErrors.length > 0 ? (
          <ul className="mt-2 flex flex-col gap-1 px-5">
            {barErrors.map(({ name, error }) => (
              <li key={name} id={`${fieldId(name)}-error`} className="text-label font-medium text-status-alert">
                {error}
              </li>
            ))}
          </ul>
        ) : null}
      </form>

      {/* Pantalla limpia: el resto de la consulta (portal a <body>). */}
      {overlayFrom ? (
        <CleanScreen
          from={overlayFrom}
          getOriginRect={getBarRect}
          labels={{
            close: copy.flow.close,
            change: copy.flow.change,
            summaryLabel: copy.flow.summaryLabel,
          }}
          summary={[
            {
              label: barFields[0].label,
              value: messageValue(barFields[0].field, valueOf(barFields[0].name)),
            },
            {
              label: barFields[1].label,
              value: messageValue(barFields[1].field, valueOf(barFields[1].name)),
            },
          ]}
          busy={sending}
          onClosed={onOverlayClosed}
          handleRef={screenRef}
          form={renderStep()}
          sent={renderSent()}
        />
      ) : null}
    </>
  );
}
