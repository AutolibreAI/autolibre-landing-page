import Image from "next/image";
import { Icon } from "@/components/ui/icon";
import { SEAL_VISUALS, sealsContent } from "@/lib/content/seals";
import type { PartnerSeal } from "@/lib/proveedores/seals";
import { cn } from "@/lib/utils";

type SealSize = "sm" | "md";

/**
 * Píldora de un sello: fondo `action` (#1c2b1c, texto blanco 14.88:1),
 * `rounded-full`, el logo del socio a la izquierda y el texto del sello en
 * Outfit. Un sello que el registro (`SEAL_VISUALS`) no conoce sale con el
 * `name` del backend y el escudo genérico: nunca se pierde.
 *
 * Sin estado ni hooks: sirve en Server Components (perfil, directorio) y en
 * islas ("Mi negocio", el alta). No es interactiva (no necesita 44px).
 *
 * El logo es decorativo (`alt=""`): el texto de la píldora ya nombra el sello.
 */
export function SealBadge({ seal, size = "md", className }: { readonly seal: PartnerSeal; readonly size?: SealSize; readonly className?: string }) {
  const visual = SEAL_VISUALS[seal.slug];
  const label = visual?.label ?? seal.name;
  const iconPx = size === "sm" ? 18 : 22;

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-full bg-action font-display font-semibold text-white",
        size === "sm" ? "gap-1.5 py-1 pr-3 pl-1 text-label" : "gap-2 py-1 pr-3.5 pl-1 text-sm",
        className,
      )}
    >
      {visual?.logo ? (
        <Image
          src={visual.logo.src}
          alt=""
          width={visual.logo.width}
          height={visual.logo.height}
          sizes={`${iconPx}px`}
          unoptimized
          className={cn("shrink-0 rounded-sm", size === "sm" ? "size-4.5" : "size-5.5")}
        />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "flex shrink-0 items-center justify-center rounded-full bg-action-hover",
            size === "sm" ? "size-4.5" : "size-5.5",
          )}
        >
          <Icon name="shield-check" size={iconPx - 6} strokeWidth={2} />
        </span>
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}

/**
 * Lista de sellos (`<ul>` con nombre accesible). Sin sellos no dibuja nada:
 * ni la lista vacía ni un hueco.
 */
export function SealList({
  seals,
  size = "md",
  className,
}: {
  readonly seals: readonly PartnerSeal[];
  readonly size?: SealSize;
  readonly className?: string;
}) {
  if (seals.length === 0) return null;
  return (
    <ul aria-label={sealsContent.listLabel} className={cn("flex flex-wrap gap-2", className)}>
      {seals.map((seal) => (
        <li key={seal.slug} className="flex max-w-full">
          <SealBadge seal={seal} size={size} />
        </li>
      ))}
    </ul>
  );
}
