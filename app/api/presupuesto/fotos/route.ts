import { NextRequest, NextResponse } from "next/server";
import { apiBaseUrl } from "@/lib/autolibre-api";
import { moduloPedidoContent } from "@/lib/content/modulo-pedido";

const errors = moduloPedidoContent.taller.contact.fotos.errors;

/**
 * Proxea la foto de un pedido al unico upload publico del backend
 * (`POST /files/quote-request-photos`, sin cuenta). Mismo motivo que el resto
 * de `lib/autolibre-api.ts`: la URL del backend no viaja al bundle del
 * cliente, y esta ruta queda como la unica superficie que ve el navegador.
 *
 * El archivo ya llega redimensionado y comprimido por el cliente
 * (`lib/image-resize.ts`): acá no se vuelve a tocar, solo se reenvia.
 */
export async function POST(req: NextRequest) {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: errors.missingFile }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: errors.missingFile }, { status: 400 });
  }

  const upstream = new FormData();
  upstream.set("file", file, file.name);

  let response: Response;
  try {
    response = await fetch(
      `${apiBaseUrl()}/api/v1/files/quote-request-photos`,
      { method: "POST", body: upstream },
    );
  } catch (error) {
    console.error("[presupuesto/fotos] error al llamar al backend", error);
    return NextResponse.json(
      { error: errors.unavailable },
      { status: 502 },
    );
  }

  const data = (await response.json().catch(() => null)) as {
    error?: unknown;
    message?: unknown;
    fileId?: unknown;
  } | null;

  if (!response.ok) {
    const message = data?.message ?? errors.rejected;
    return NextResponse.json(
      { error: Array.isArray(message) ? message.join(" ") : message },
      { status: response.status >= 500 ? 502 : 400 },
    );
  }

  if (typeof data?.fileId !== "string") {
    return NextResponse.json(
      { error: errors.unavailable },
      { status: 502 },
    );
  }

  return NextResponse.json({ fileId: data.fileId });
}
