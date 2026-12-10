"use client";

import { useState } from "react";
import { AltaField, altaInput } from "@/components/proveedores/registro/alta-controls";
import { SealBadge } from "@/components/proveedores/seal-badge";
import { ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import { Icon } from "@/components/ui/icon";
import { ACCOUNT_SEALS_HREF } from "@/lib/account/paths";
import { SEAL_CODE_PREFIXES, SEAL_VISUALS, sealsContent } from "@/lib/content/seals";
import { setSealFlowCode, useSealFlow } from "@/lib/proveedores/seal-flow";
import { findSealByCode, normalizeSealCode, sendableSealCode, type PartnerSeal } from "@/lib/proveedores/seals";
import { cn } from "@/lib/utils";

const { registro } = sealsContent;

/** Un código reconocido por su prefijo: el sello (para la píldora) y el socio (para el copy). */
type KnownSeal = { readonly seal: PartnerSeal; readonly partner: string; readonly label: string };

/**
 * El sello de un código según su prefijo (`ADX-…` ⇒ «Equipado por
 * Autodiagnóstico»), o `null` si es de un socio que el registro no conoce:
 * entonces el copy es genérico y no hay píldora. El código se manda igual;
 * el backend decide.
 */
function knownSealFor(code: string | null | undefined): KnownSeal | null {
  const found = findSealByCode(code, SEAL_VISUALS);
  if (!found) return null;
  const { label, partner } = found.entry;
  return { seal: { slug: found.slug, name: label }, partner, label };
}

/** Mientras se tipea: mayúsculas y sin espacios (los guiones se reponen al salir). */
function typedCode(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

/**
 * Landing "Sumá tu negocio" con el código del QR (`?code=`): confirma que ya
 * está cargado, con el sello a la vista, para que la persona no tenga que
 * escribir nada. Lee el código guardado (`lib/proveedores/seal-flow.ts`; lo
 * guarda `RegistroFlowMount` al leer la URL), así que también se ve al volver
 * a la landing desde el login. Sin código no dibuja nada.
 *
 * Aparece después de hidratar (el HTML del server es el mismo para todos y
 * cacheable): corre lo de abajo SOLO para quien llegó por el QR.
 */
export function SealCodeBanner() {
  const { code } = useSealFlow();
  if (!code) return null;
  const known = knownSealFor(code);
  return (
    <div role="status" className="flex flex-col gap-3 rounded-card border border-card-line bg-brand-50 p-4 sm:p-5">
      {known ? <SealBadge seal={known.seal} className="self-start" /> : null}
      <div className="flex flex-col gap-1">
        <p className="font-display text-lg leading-snug font-semibold text-fg">{registro.banner.title(known)}</p>
        <p className="text-base text-fg-muted">
          {registro.banner.codeLabel}:{" "}
          <strong className="font-semibold tracking-wide text-fg tabular-nums">{code}</strong>
        </p>
        <p className="text-base text-fg-muted">{registro.banner.body(known)}</p>
      </div>
    </div>
  );
}

/**
 * El código en el último paso del alta. Con código (vino del QR): la
 * confirmación "aplicado", con la opción de cambiarlo o quitarlo. Sin código:
 * un `<details>` discreto ("¿Tenés un código…?") que abre el campo, para
 * quien llegó sin escanear.
 *
 * Nunca bloquea el envío: un código que no se puede mandar se avisa al lado y
 * el alta sale igual, sin él (y el resultado dice que se puede canjear
 * después). Lo escrito se guarda al tipear, así sobrevive a volver a entrar.
 */
export function SealCodeField() {
  const { code } = useSealFlow();
  /** Lo que está en el campo mientras se edita; `null` = el campo no se tocó. */
  const [draft, setDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const value = draft ?? code ?? "";
  const showApplied = code !== null && !editing && draft === null;
  const invalid = value !== "" && sendableSealCode(value) === null;

  if (showApplied) {
    const known = knownSealFor(code);
    return (
      <section aria-labelledby="alta-sello" className="flex flex-col gap-3 rounded-card bg-brand-50 p-4 sm:p-5">
        {known ? <SealBadge seal={known.seal} className="self-start" /> : null}
        <div className="flex flex-col gap-1">
          <h2 id="alta-sello" className="flex items-center gap-2 text-base font-semibold text-fg">
            <Icon name="check" size={18} strokeWidth={2.4} className="shrink-0 text-brand-hover" />
            <span>
              {registro.field.appliedTitle(known)}:{" "}
              <span className="tracking-wide tabular-nums">{code}</span>
            </span>
          </h2>
          <p className="text-sm text-fg-muted">{registro.field.appliedBody}</p>
        </div>
        <div className="flex flex-wrap gap-x-5">
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setDraft(code);
            }}
            className="inline-flex min-h-11 items-center font-semibold text-fg underline underline-offset-4"
          >
            {registro.field.change}
          </button>
          <button
            type="button"
            onClick={() => {
              setSealFlowCode("");
              setDraft(null);
              setEditing(false);
            }}
            className="inline-flex min-h-11 items-center font-semibold text-fg-muted underline underline-offset-4"
          >
            {registro.field.remove}
          </button>
        </div>
      </section>
    );
  }

  return (
    // Cerrado por defecto (discreto); "Cambiar código" lo abre. Una vez abierto
    // lo maneja el navegador: no se cierra solo si se borra lo escrito.
    <details open={editing ? true : undefined} className="group flex flex-col">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 self-start font-semibold text-fg underline underline-offset-4 [&::-webkit-details-marker]:hidden">
        {registro.field.toggle}
        <Icon
          name="chevron-down"
          size={18}
          strokeWidth={2}
          className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <AltaField
        label={registro.field.label}
        htmlFor="prov-seal-code"
        error={invalid ? registro.field.invalid : null}
        errorId="prov-seal-code-error"
        className="mt-2"
      >
        <Input
          id="prov-seal-code"
          name="seal_code"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={value}
          onChange={(event) => {
            const next = typedCode(event.target.value);
            setDraft(next);
            setSealFlowCode(next);
          }}
          onBlur={() => {
            const next = normalizeSealCode(value, SEAL_CODE_PREFIXES);
            setDraft(next);
            setSealFlowCode(next);
          }}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? "prov-seal-code-error" : undefined}
          className={cn(altaInput, "tracking-wide")}
        />
      </AltaField>
    </details>
  );
}

/** Qué pasó con el código en el alta que acaba de salir. */
export type SealOutcome =
  | { readonly kind: "applied"; readonly code: string }
  | { readonly kind: "not-applied" }
  /** 409: la solicitud ya existía, el código no se sumó a ella. */
  | { readonly kind: "already-registered"; readonly code: string };

/**
 * En la pantalla de estado del alta: el código aplicado (el sello se activa
 * al aprobar el taller, NO ahora) o, si no se pudo aplicar, un aviso suave
 * (no es un error: el registro salió) con la salida del canje en "Mi negocio".
 */
export function SealCodeResult({ outcome }: { readonly outcome: SealOutcome }) {
  if (outcome.kind === "applied") {
    const known = knownSealFor(outcome.code);
    return (
      <section aria-labelledby="alta-sello-resultado" className="flex flex-col gap-3 rounded-card bg-brand-50 p-4 sm:p-5">
        {known ? <SealBadge seal={known.seal} className="self-start" /> : null}
        <h2 id="alta-sello-resultado" className="text-base font-semibold text-fg">
          {registro.result.appliedTitle(known)}
        </h2>
        <p className="text-base text-fg-muted">{registro.result.appliedBody(outcome.code, known)}</p>
      </section>
    );
  }
  const already = outcome.kind === "already-registered";
  return (
    <section
      aria-labelledby="alta-sello-resultado"
      className="flex gap-3 rounded-card border border-card-line bg-card p-4 sm:p-5"
    >
      <Icon name="info" size={20} strokeWidth={1.8} className="mt-0.5 shrink-0 text-fg-muted" />
      <div className="flex flex-col gap-1">
        <h2 id="alta-sello-resultado" className="text-base font-semibold text-fg">
          {already ? registro.later.pendingTitle(knownSealFor(outcome.code)) : registro.result.notAppliedTitle}
        </h2>
        <p className="text-base text-fg-muted">
          {already ? registro.later.pendingBody(outcome.code) : registro.result.notAppliedBody}
        </p>
      </div>
    </section>
  );
}

/**
 * El alta abrió con una cuenta que YA tiene negocio (o una solicitud en
 * revisión) y trae un código guardado del QR: el código no puede ir en un
 * alta nueva, así que se ofrece el canje en "Mi negocio" (que lo trae
 * cargado) o, con la solicitud en revisión, se pide guardarlo para después.
 */
export function SealCodeLater({ variant }: { readonly variant: "existing" | "pending" }) {
  const { code } = useSealFlow();
  if (!code) return null;
  const existing = variant === "existing";
  const known = knownSealFor(code);
  return (
    <section
      aria-labelledby="alta-sello-despues"
      className={cn("flex flex-col gap-3 rounded-card p-4 sm:p-5", existing ? "bg-brand-50" : "border border-card-line bg-card")}
    >
      {known ? <SealBadge seal={known.seal} className="self-start" /> : null}
      <h2 id="alta-sello-despues" className="text-base font-semibold text-fg">
        {existing ? registro.later.existingTitle(known) : registro.later.pendingTitle(known)}
      </h2>
      <p className="text-base text-fg-muted">
        {existing ? registro.later.existingBody(code) : registro.later.pendingBody(code)}
      </p>
      {existing ? (
        <ButtonLink href={ACCOUNT_SEALS_HREF} prefetch={false} variant="primary" size="48" className="self-start">
          {registro.later.existingCta}
        </ButtonLink>
      ) : null}
    </section>
  );
}
