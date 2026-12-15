/**
 * IndexNow: avisa a Bing y a los demás buscadores adheridos que una URL es
 * nueva o cambió (https://www.indexnow.org/documentation). Google NO lo usa:
 * descubre las notas por el sitemap y los links internos.
 *
 * La clave es pública por diseño: el buscador la compara con el archivo
 * `public/<clave>.txt` para comprobar que el aviso sale del dueño del sitio.
 * Si se cambia, hay que renombrar ese archivo y su contenido.
 */
export const INDEXNOW_KEY = "f534a8f02ce9c4ed94025b3720ef5dba";

const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
const TIMEOUT_MS = 10_000;

/** Avisa una URL de `siteUrl`. Tira si IndexNow no la acepta (200 o 202). */
export async function submitToIndexNow(siteUrl: string, path: string): Promise<void> {
  const response = await fetch(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: new URL(siteUrl).host,
      key: INDEXNOW_KEY,
      keyLocation: `${siteUrl}/${INDEXNOW_KEY}.txt`,
      urlList: [`${siteUrl}${path}`],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) throw new Error(`IndexNow respondió ${response.status}`);
}
