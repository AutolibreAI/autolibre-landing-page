import { revalidateTag } from "next/cache";
import { after, NextRequest, NextResponse } from "next/server";
import { BLOG_PUBLIC } from "@/lib/blog/visibility";
import { publishedPostId } from "@/lib/blog/webhook";
import { HYGRAPH_CACHE_TAG } from "@/lib/hygraph/client";
import { getPostPathById } from "@/lib/hygraph/posts";
import { secretMatches } from "@/lib/revalidation";
import { siteConfig } from "@/lib/seo/config";
import { submitToIndexNow } from "@/lib/seo/indexnow";

/**
 * Avisa la nota a IndexNow. Nunca tira: es un extra, y un fallo acá no puede
 * afectar la invalidación del cache. El resultado queda en los logs.
 */
async function notifyIndexNow(postId: string): Promise<void> {
  try {
    const path = await getPostPathById(postId);
    if (!path) {
      console.warn(`[indexnow] el post ${postId} no figura publicado: no se avisa`);
      return;
    }
    await submitToIndexNow(siteConfig.url, path);
    console.log(`[indexnow] avisado: ${path}`);
  } catch (error) {
    console.error(`[indexnow] no se pudo avisar el post ${postId}:`, error);
  }
}

/**
 * Webhook de Hygraph (Project settings > Webhooks). Al publicar, despublicar
 * o editar un post, una categoría o un tag invalida todo lo que se leyó de
 * Hygraph, así que el blog se actualiza en segundos sin esperar la ventana de
 * revalidación ni un deploy. Las categorías y los tags entran porque su
 * bajada, su SEO y el texto pilar se muestran en las páginas del blog.
 *
 * Configuración en Hygraph:
 *   URL      https://autolibre.ai/api/revalidate
 *   Método   POST
 *   Headers  x-revalidate-secret: <el valor de HYGRAPH_REVALIDATE_SECRET>
 *   Trigger  Models Post, Category, Tag · Stage Published ·
 *            Actions Publish, Unpublish, Update
 *   Payload  Include payload activado: sin él el cache se invalida igual,
 *            pero no se sabe qué post avisar a IndexNow
 */
export async function POST(request: NextRequest) {
  const secret = process.env.HYGRAPH_REVALIDATE_SECRET?.trim();

  // Sin secreto configurado la ruta queda cerrada: mejor un 500 visible que
  // un endpoint público que cualquiera puede usar para vaciar el cache.
  if (!secret) {
    return NextResponse.json(
      { error: "HYGRAPH_REVALIDATE_SECRET no está configurado." },
      { status: 500 },
    );
  }

  if (!secretMatches(request.headers.get("x-revalidate-secret"), secret)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  // `{ expire: 0 }` y no `"max"`: con stale-while-revalidate la primera visita
  // después de publicar seguiría viendo la versión vieja. Para un webhook la
  // doc de Next recomienda expirar de inmediato.
  revalidateTag(HYGRAPH_CACHE_TAG, { expire: 0 });

  // Al publicar una nota se avisa a los buscadores. Solo en producción: un
  // preview no puede avisar URLs del sitio real.
  const postId = publishedPostId(await request.json().catch(() => null));
  if (postId && BLOG_PUBLIC && process.env.VERCEL_ENV === "production") {
    after(() => notifyIndexNow(postId));
  }

  return NextResponse.json({ revalidated: true, now: Date.now() });
}
