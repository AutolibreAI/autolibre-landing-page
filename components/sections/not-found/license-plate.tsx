import { cn } from "@/lib/utils";

type LicensePlateProps = {
  /** Texto de la franja azul ("REPÚBLICA ARGENTINA"). */
  readonly country: string;
  /** Lo que dice la patente ("AB 404 NF"). */
  readonly number: string;
  /** Nombre accesible del dibujo entero (`role="img"`). */
  readonly label: string;
  readonly className?: string;
};

/**
 * Patente Mercosur argentina dibujada, ladeada como si se hubiera aflojado un
 * tornillo. Va arriba del `<h1>` del 404 y dice "AB 404 NF".
 *
 * Server Component, SVG inline, cero JS. Todo color sale de tokens de
 * `@theme` (`signal-blue`, `flag-*`, `fg`) vía clases `fill-*`/`stroke-*`. El
 * texto va en Outfit (`font-display`): no se suma una tercera tipografía por
 * un chiste, y `textLength` lo estira al ancho exacto de la placa con
 * cualquier fuente.
 *
 * Accesible como una sola imagen (`role="img"` + `aria-label`): el lector de
 * pantalla anuncia "error 404" sin deletrear la patente. El `<h1>` es el
 * mensaje, no la patente.
 */
export function LicensePlate({ country, number, label, className }: LicensePlateProps) {
  return (
    <svg viewBox="-14 -12 448 186" role="img" aria-label={label} className={cn("h-auto", className)}>
      <defs>
        <clipPath id="nf-plate-clip">
          <rect width="420" height="136" rx="12" />
        </clipPath>
        {/* Sombra "objeto" de DESIGN.md: desplazada hacia abajo y difusa, en `ink`. */}
        <filter id="nf-plate-shadow" x="-10%" y="-20%" width="120%" height="160%">
          {/* `var()` no vale en un atributo de presentación: va por `style`. */}
          <feDropShadow
            dx="0"
            dy="10"
            stdDeviation="9"
            floodOpacity="0.2"
            style={{ floodColor: "var(--color-ink)" }}
          />
        </filter>
      </defs>

      <g transform="rotate(-3 210 68)" filter="url(#nf-plate-shadow)">
        <g clipPath="url(#nf-plate-clip)">
          <rect width="420" height="136" className="fill-white" />
          <rect width="420" height="32" className="fill-signal-blue" />
        </g>
        <rect
          x="1.5"
          y="1.5"
          width="417"
          height="133"
          rx="11"
          fill="none"
          className="stroke-fg"
          strokeWidth="3"
        />

        {/* Cruz del Sur del logo Mercosur, a la izquierda de la franja. */}
        <g className="fill-white">
          <circle cx="20" cy="10" r="2" />
          <circle cx="29" cy="16" r="2.4" />
          <circle cx="17" cy="22" r="1.8" />
          <circle cx="25" cy="26" r="1.6" />
        </g>

        <text
          x="210"
          y="22"
          textAnchor="middle"
          className="fill-white font-display"
          fontSize="15"
          fontWeight="600"
          letterSpacing="3"
        >
          {country}
        </text>

        {/* Banderita argentina, a la derecha de la franja. */}
        <rect x="376" y="7" width="30" height="18" rx="1.5" className="fill-flag-celeste" />
        <rect x="376" y="13" width="30" height="6" className="fill-white" />
        <circle cx="391" cy="16" r="2.3" className="fill-flag-sun" />

        <text
          x="210"
          y="111"
          textAnchor="middle"
          textLength="364"
          lengthAdjust="spacingAndGlyphs"
          className="fill-fg font-display"
          fontSize="74"
          fontWeight="700"
        >
          {number}
        </text>
      </g>
    </svg>
  );
}
