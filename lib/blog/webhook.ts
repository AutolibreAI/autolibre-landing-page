/**
 * Id del post que se acaba de publicar según el cuerpo del webhook de Hygraph
 * (`{ operation, data: { __typename, id, stage } }`), o `null` si el evento es
 * otro (borrador, despublicación, categoría, tag) o si el webhook está
 * configurado sin "Include payload" y el cuerpo no trae los datos.
 */
export function publishedPostId(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const { operation, data } = body as { operation?: unknown; data?: unknown };

  if (operation !== "publish" || typeof data !== "object" || data === null) return null;
  const { __typename, id, stage } = data as Record<string, unknown>;

  if (__typename !== "Post" || typeof id !== "string" || !id) return null;
  return stage === undefined || stage === "PUBLISHED" ? id : null;
}
