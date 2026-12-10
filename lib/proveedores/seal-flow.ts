import { useSyncExternalStore } from "react";
import { SEAL_CODE_PREFIXES } from "@/lib/content/seals";
import { normalizeSealCode, sendableUtm, SEAL_CODE_MAX_LENGTH } from "@/lib/proveedores/seals";

/**
 * Lo que trae el QR del folleto de Autodiagnóstico
 * (`/proveedores/registro?utm_source=…&utm_medium=…&code=ADX-…`) y tiene que
 * llegar al `POST` del alta aunque en el medio la persona pase por la landing,
 * por `/ingresar` (ida y vuelta de Google, verificación por código) o recargue.
 *
 * Viaja en `sessionStorage`, como el intent pendiente del registro
 * (`lib/auth/pending-signup-intent.ts`): sobrevive a esas navegaciones en la
 * misma pestaña, no queda en el historial ni en la URL de vuelta del login, y
 * se va solo al cerrar la pestaña. Se borra al enviar el alta. Si el negocio
 * ya existía, queda: "Mi negocio" lo ofrece en el canje.
 *
 * Sin storage (modo privado estricto) queda en memoria: vale mientras no se
 * recargue la página (la landing lo muestra y lo escrito a mano en el
 * formulario igual viaja), pero no sobrevive al login.
 */
const STORAGE_KEY = "al_seal_flow";
/** El doble del tope del backend: alcanza para mostrar lo que vino y corregirlo. */
const STORED_CODE_MAX_LENGTH = SEAL_CODE_MAX_LENGTH * 2;

export type SealFlow = {
  /** Código normalizado (`ADX-7KQ4-M9P2`), o `null`. */
  readonly code: string | null;
  readonly utmSource: string | null;
  readonly utmMedium: string | null;
};

const EMPTY: SealFlow = { code: null, utmSource: null, utmMedium: null };

const listeners = new Set<() => void>();
/** Último valor leído, por su JSON: `useSyncExternalStore` pide la MISMA referencia. */
let cache: { readonly raw: string | null; readonly value: SealFlow } = { raw: null, value: EMPTY };
/** Respaldo en memoria cuando `sessionStorage` no está disponible. */
let memory: SealFlow = EMPTY;

function emit() {
  for (const listener of listeners) listener();
}

function parse(raw: string | null): SealFlow {
  if (!raw) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return EMPTY;
    const record = value as Record<string, unknown>;
    const text = (key: string) => (typeof record[key] === "string" && record[key] ? (record[key] as string) : null);
    return { code: text("code"), utmSource: text("utmSource"), utmMedium: text("utmMedium") };
  } catch {
    return EMPTY;
  }
}

export function readSealFlow(): SealFlow {
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return memory;
  }
  if (raw !== cache.raw) cache = { raw, value: parse(raw) };
  return cache.value;
}

function write(next: SealFlow) {
  try {
    if (!next.code && !next.utmSource && !next.utmMedium) window.sessionStorage.removeItem(STORAGE_KEY);
    else window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    memory = next;
  }
  emit();
}

/**
 * Guarda lo que trae la URL. Solo pisa lo que viene: entrar a la landing sin
 * parámetros (el link de vuelta del login) no borra el código del QR.
 */
export function captureSealFlow(params: { get(name: string): string | null }) {
  const rawCode = params.get("code");
  // Se guarda aunque no se pueda mandar (más largo que el tope): así la
  // persona lo ve y lo corrige. Se corta igual para no guardar basura.
  const code = rawCode ? normalizeSealCode(rawCode, SEAL_CODE_PREFIXES).slice(0, STORED_CODE_MAX_LENGTH) || null : null;
  const utmSource = sendableUtm(params.get("utm_source"));
  const utmMedium = sendableUtm(params.get("utm_medium"));
  if (!code && !utmSource && !utmMedium) return;
  const current = readSealFlow();
  const next: SealFlow = {
    code: code ?? current.code,
    utmSource: utmSource ?? current.utmSource,
    utmMedium: utmMedium ?? current.utmMedium,
  };
  if (next.code === current.code && next.utmSource === current.utmSource && next.utmMedium === current.utmMedium) return;
  write(next);
}

/** El código que cargó la persona a mano (vacío = sin código). */
export function setSealFlowCode(raw: string) {
  const code = normalizeSealCode(raw, SEAL_CODE_PREFIXES) || null;
  const current = readSealFlow();
  if (current.code === code) return;
  write({ ...current, code });
}

/** Después de un alta enviada: el código ya viajó (aplicado o no) y la medición también. */
export function clearSealFlow() {
  write(EMPTY);
}

/** Solo el código (después de canjearlo en "Mi negocio"); las UTM ya no importan ahí. */
export function clearSealFlowCode() {
  const current = readSealFlow();
  if (current.code) write({ ...current, code: null });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Lo guardado, reactivo. Vacío en el server y en la hidratación. */
export function useSealFlow(): SealFlow {
  return useSyncExternalStore(subscribe, readSealFlow, () => EMPTY);
}
