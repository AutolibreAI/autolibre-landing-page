/**
 * Compatibilidad del adaptador OBD2: lectura de la respuesta del backend y
 * búsqueda por marca, modelo y año (AUT-97).
 *
 * Módulo puro y sin imports: lo usan el server, la isla del buscador y las
 * pruebas de `scripts/compatibility` (`node --test`).
 */

/** Una versión del catálogo con la que se intentó usar el adaptador. */
export interface CompatibilityEntry {
  readonly brand: string;
  readonly model: string;
  readonly trim: string;
  readonly year: number;
  /** Autos DISTINTOS con los que se intentó (no conexiones). */
  readonly attemptedVehicles: number;
  /** De esos, en cuántos el adaptador trajo datos. */
  readonly connectedVehicles: number;
}

/**
 * El catálogo viene en mayúsculas ("TOYOTA COROLLA"). Pasa a "Toyota Corolla"
 * solo las palabras de letras que tienen alguna vocal: las siglas (BMW, MG) y
 * los nombres con números o guiones (HR-V, 208) quedan como están.
 */
export function displayName(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map((word) =>
      /^\p{Lu}+$/u.test(word) && /[AEIOUÁÉÍÓÚ]/.test(word)
        ? word[0] + word.slice(1).toLowerCase()
        : word,
    )
    .join(" ");
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/**
 * Parseo defensivo de `GET /scanner-compatibility`. `null` si la respuesta no
 * tiene la forma esperada: no es lo mismo que "todavía no se probó ninguno".
 * Una fila incompleta se descarta sola.
 */
export function parseCompatibility(payload: unknown): CompatibilityEntry[] | null {
  if (typeof payload !== "object" || payload === null) return null;
  const { vehicles } = payload as { vehicles?: unknown };
  if (!Array.isArray(vehicles)) return null;

  return vehicles.flatMap((raw: unknown): CompatibilityEntry[] => {
    if (typeof raw !== "object" || raw === null) return [];
    const { brand, model, trim, year, attemptedVehicles, connectedVehicles } = raw as Record<
      string,
      unknown
    >;
    if (typeof brand !== "string" || !brand.trim()) return [];
    if (typeof model !== "string" || !model.trim()) return [];
    if (!isCount(year) || !isCount(attemptedVehicles) || !isCount(connectedVehicles)) return [];
    return [
      {
        brand: displayName(brand),
        model: displayName(model),
        trim: typeof trim === "string" ? trim.trim() : "",
        year,
        attemptedVehicles,
        connectedVehicles,
      },
    ];
  });
}

const byName = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });
const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

export function brandsOf(entries: readonly CompatibilityEntry[]): string[] {
  return unique(entries.map((entry) => entry.brand)).sort(byName);
}

export function modelsOf(entries: readonly CompatibilityEntry[], brand: string): string[] {
  return unique(
    entries.filter((entry) => entry.brand === brand).map((entry) => entry.model),
  ).sort(byName);
}

/** Años probados de un modelo, del más nuevo al más viejo. */
export function yearsOf(
  entries: readonly CompatibilityEntry[],
  brand: string,
  model: string,
): number[] {
  return unique(
    entries
      .filter((entry) => entry.brand === brand && entry.model === model)
      .map((entry) => entry.year),
  ).sort((a, b) => b - a);
}

/** Solo las versiones en las que el adaptador trajo datos: lo único que se publica. */
export function connectedOnly(entries: readonly CompatibilityEntry[]): CompatibilityEntry[] {
  return entries.filter((entry) => entry.connectedVehicles > 0);
}

export interface ConnectedCar {
  /** Autos distintos de esa marca, modelo y año en los que trajo datos. */
  readonly vehicles: number;
  readonly trims: readonly string[];
}

/** `null` si no hay ninguna conexión exitosa con ese auto. */
export function lookupCompatibility(
  entries: readonly CompatibilityEntry[],
  car: { readonly brand: string; readonly model: string; readonly year: number },
): ConnectedCar | null {
  const connected = connectedOnly(entries).filter(
    (entry) => entry.brand === car.brand && entry.model === car.model && entry.year === car.year,
  );
  if (connected.length === 0) return null;
  return {
    // Cada auto tiene una sola versión de catálogo: sumar no lo repite.
    vehicles: connected.reduce((total, entry) => total + entry.connectedVehicles, 0),
    trims: unique(connected.map((entry) => entry.trim).filter(Boolean)).sort(byName),
  };
}

export interface ConnectedBrand {
  readonly brand: string;
  readonly cars: readonly CompatibilityEntry[];
}

/** Los autos en los que el adaptador trajo datos, por marca (lista de la página). */
export function connectedByBrand(entries: readonly CompatibilityEntry[]): ConnectedBrand[] {
  const connected = connectedOnly(entries);
  return brandsOf(connected).map((brand) => ({
    brand,
    cars: connected
      .filter((entry) => entry.brand === brand)
      .sort((a, b) => byName(a.model, b.model) || a.year - b.year || byName(a.trim, b.trim)),
  }));
}
