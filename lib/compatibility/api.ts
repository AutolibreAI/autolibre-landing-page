import { apiBaseUrl } from "@/lib/autolibre-api";
import { parseCompatibility, type CompatibilityEntry } from "@/lib/compatibility/lookup";

/** Un día: las pruebas nuevas son pocas y cada regeneración es una escritura ISR. */
const COMPATIBILITY_REVALIDATE_SECONDS = 86400;

/**
 * Con qué autos se probó el adaptador OBD2 (`GET /scanner-compatibility`,
 * público). Es la misma información que la tabla de compatibilidad del admin.
 *
 * `null` —nunca tira— si el backend no contesta o responde otra cosa: la
 * página decide cómo seguir. Una lista vacía sí es una respuesta válida.
 */
export async function fetchCompatibility(): Promise<CompatibilityEntry[] | null> {
  try {
    const response = await fetch(`${apiBaseUrl()}/api/v1/scanner-compatibility`, {
      next: { revalidate: COMPATIBILITY_REVALIDATE_SECONDS },
    });
    if (!response.ok) {
      console.error(`[compatibilidad] el backend respondió ${response.status}.`);
      return null;
    }
    const entries = parseCompatibility(await response.json());
    if (entries === null) console.error("[compatibilidad] respuesta con otra forma.");
    return entries;
  } catch (error) {
    console.error("[compatibilidad] no se pudo leer:", error);
    return null;
  }
}
