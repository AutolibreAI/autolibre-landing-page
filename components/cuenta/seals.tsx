"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useId, useRef, useState } from "react";
import { SealList } from "@/components/proveedores/seal-badge";
import { Button } from "@/components/ui/button";
import { PillInput } from "@/components/ui/pill-input";
import { redeemSealCode } from "@/lib/account/client";
import { ACCOUNT_SEALS_ANCHOR } from "@/lib/account/paths";
import { SEAL_CODE_PREFIXES, sealsContent } from "@/lib/content/seals";
import { clearSealFlowCode, readSealFlow } from "@/lib/proveedores/seal-flow";
import { normalizeSealCode, sendableSealCode, withSeal, type PartnerSeal } from "@/lib/proveedores/seals";
import { cn } from "@/lib/utils";

const { account } = sealsContent;

type Feedback =
  | { readonly kind: "success"; readonly message: string }
  | { readonly kind: "error"; readonly message: string }
  | null;

/**
 * "Sellos" en el Resumen de "Mi negocio": los sellos del negocio elegido y el
 * canje de un código (`POST /partners/{id}/seal-redemptions`).
 *
 * - Los sellos salen de `GET /partners/{id}` (el perfil ya leído). `null` =
 *   todavía no se sabe o el perfil no está visible: se muestra solo el canje.
 * - Si la persona llegó por el QR del folleto con un negocio ya aprobado, el
 *   código viene cargado (`lib/proveedores/seal-flow.ts`).
 * - 200 es éxito también con `alreadyHadSeal` (el código no se gastó). 404
 *   = inválido o ya usado, sin distinguir (a propósito, lo decide el
 *   backend). 403 = la cuenta no es miembro activo de ese negocio.
 *
 * Ancla `#sellos`: el alta manda acá a quien ya tiene negocio.
 */
export function SealsCard({
  partnerId,
  seals,
  className,
}: {
  readonly partnerId: string;
  readonly seals: readonly PartnerSeal[] | null;
  readonly className?: string;
}) {
  const { getToken } = useAuth();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  // Lazy: se lee una vez, en el browser (esta isla no se renderiza en el server).
  const [prefilled] = useState(() => (typeof window === "undefined" ? null : readSealFlow().code));
  const [code, setCode] = useState(prefilled ?? "");
  const [redeemed, setRedeemed] = useState<readonly PartnerSeal[]>([]);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  // `/cuenta#sellos` (desde el alta): la tarjeta aparece después de cargar los
  // negocios, así que el salto del navegador al ancla no la encuentra. Se
  // hace acá, una vez, y el foco queda en el campo (con el código ya cargado).
  useEffect(() => {
    if (window.location.hash !== `#${ACCOUNT_SEALS_ANCHOR}`) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    inputRef.current?.closest("section")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const shown = redeemed.reduce<readonly PartnerSeal[]>((list, seal) => withSeal(list, seal), seals ?? []);
  const errorMessage = feedback?.kind === "error" ? feedback.message : null;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const normalized = normalizeSealCode(code, SEAL_CODE_PREFIXES);
    setCode(normalized);
    if (!normalized) {
      setFeedback({ kind: "error", message: account.errors.empty });
      inputRef.current?.focus();
      return;
    }
    // Más largo que el tope o con caracteres raros: no existe, sin ir al backend.
    const sendable = sendableSealCode(normalized);
    if (!sendable) {
      setFeedback({ kind: "error", message: account.errors.invalid });
      inputRef.current?.focus();
      return;
    }

    setPending(true);
    setFeedback(null);
    const result = await redeemSealCode(partnerId, sendable, getToken);
    setPending(false);

    if (result.kind === "success") {
      setRedeemed((list) => withSeal(list, result.seal));
      setCode("");
      clearSealFlowCode();
      setFeedback({
        kind: "success",
        message: result.alreadyHadSeal ? account.alreadyHad(result.seal.name) : account.success(result.seal.name),
      });
      return;
    }
    setFeedback({ kind: "error", message: account.errors[result.kind] });
    inputRef.current?.focus();
  }

  return (
    <section
      id={ACCOUNT_SEALS_ANCHOR}
      aria-labelledby={titleId}
      className={cn("flex scroll-mt-24 flex-col gap-4 rounded-card border border-card-line bg-card p-5 sm:p-6", className)}
    >
      <div className="flex flex-col gap-1">
        <h3 id={titleId} className="font-display text-xl font-bold text-fg">
          {account.title}
        </h3>
        <p className="text-sm text-fg-muted">{account.body}</p>
      </div>

      {shown.length > 0 ? (
        <SealList seals={shown} />
      ) : seals === null ? null : (
        <p className="text-sm text-fg-muted">{account.empty}</p>
      )}

      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <PillInput
          ref={inputRef}
          id={`${titleId}-codigo`}
          name="seal_code"
          label={account.form.label}
          size="52"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={code}
          onChange={(event) => {
            setCode(event.target.value.replace(/\s+/g, "").toUpperCase());
            if (feedback?.kind === "error") setFeedback(null);
          }}
          onBlur={() => setCode((value) => normalizeSealCode(value, SEAL_CODE_PREFIXES))}
          hint={prefilled && code === prefilled ? account.form.prefilledHint : undefined}
          error={errorMessage}
          inputClassName="tracking-wide"
        />
        <Button type="submit" variant="primary" size="48" disabled={pending} className="self-start">
          {pending ? account.form.submitting : account.form.submit}
        </Button>
      </form>

      <p aria-live="polite" aria-atomic="true" className="text-sm font-semibold text-status-ok empty:hidden">
        {feedback?.kind === "success" ? feedback.message : ""}
      </p>
    </section>
  );
}
