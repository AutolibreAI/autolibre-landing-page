---
name: blog-post
description: >
  Orquesta el pipeline completo de un post del blog de AutoLibre, de plan.yaml (o de un mail "Blog para publicar")
  a Hygraph DRAFT, en modo autónomo: corre de punta a punta y reporta al final. Nunca publica.
  Trigger: /blog-post <slug>, "hacer / armar / sacar el post <slug>", o "tenemos un mail nuevo para el blog".
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "2.0"
---

## Regla de oro: modo autónomo (decisión del owner, 2026-09-30, reconfirmada el 2026-12-10)

"Vos creá, yo luego corrijo." Los 🛑 GATE de abajo y de los sub-skills son **checkpoints**, NO paradas: en cada uno
registrás lo decidido (para el reporte final) y **seguís sin preguntar**. Esto pisa cualquier "STOP / esperá el sí"
de `blog-brief`, `blog-import`, `blog-images` y `blog-to-hygraph` cuando corren dentro de `/blog-post`.
El post termina en DRAFT: el owner lo revisa, corrige y publica él. Ese es el control humano.

Solo frenás y preguntás ante:
- `blockedBy` con texto, slug duplicado en Hygraph, categoría inexistente, o la ficha y `plan.yaml` contradiciéndose
  en slug/categoría.
- Errores que no se resuelven solos: validate en rojo tras 3 intentos, upload a S3 ≠ 204, asset sin
  `ASSET_UPLOAD_COMPLETE`, roundtrip que difiere, error GraphQL en el dry run.
- Gasto fuera de lo normal: más de 2 rondas de imágenes por post (ver `blog-images`).
- Cualquier cosa irreversible o pública: publicar un Post, `delete*`, mandar mails o mensajes.

Nunca publiques un Post: termina en DRAFT y lo publica el humano. Su portada, sus tags y su categoría **sí** los publicás
vos antes de cerrar (paso 11 de `blog-to-hygraph`; decisión del owner, 2026-12-16): un post nunca sale incompleto.

Para varios posts a la vez: corré en paralelo lo que es independiente (fact-checkers, generación de imágenes) y
las escrituras en Hygraph de a una (límite de operaciones concurrentes).

## Paso 0: intake de mails (notas externas)

Cuando el pedido es "llegó un mail para el blog" (o no hay slug): las notas las manda Nicolás
(`nicolas@autolibre.ai`) con asunto `Blog para publicar · <título> · <dd/mm>`.

1. Gmail `search_threads`: `from:nicolas@autolibre.ai subject:"Blog para publicar" newer_than:14d`.
2. Pendientes = los que no tienen `inbox/<slug>.md` (el slug sale de la ficha del mail). Procesá **todos** los
   pendientes, en orden de fecha de publicación, sin preguntar cuáles.
3. Por cada uno, `get_thread` y armá `content-pipeline/inbox/<slug>.md` con el formato de los existentes
   (`<!-- nota de origen -->`, `# Ficha` en tabla, `# Prompt de portada (Nano Banana)`, `# Nota` en Markdown):
   - Gmail devuelve texto plano: reconstruí headings `##`/`###` (secciones y preguntas de la FAQ), viñetas `-`
     y tablas Markdown (las tablas llegan aplanadas: "Col1 Col2 Col3" por fila; contá las columnas del encabezado).
   - Links `https://www.google.com/url?q=<URL>&…` → la `<URL>` real decodificada. `autolibre.ai/pedido` → `/pedido`.
   - Links `<javascript:void(0);>` = links internos rotos por Gmail: resolvelos por el texto del ancla a
     `/blog/<categoría>/<slug>` de un post de `plan.yaml` (p. ej. "testigos del tablero…" →
     `/blog/diagnostico-y-fallas/testigos-del-tablero-colores`). Sin destino claro → texto sin link.
4. Sumá el post a `plan.yaml` al final: `slug`, `title`, `category` (slug de la ficha), `tags` (slugs; si la ficha
   propone uno nuevo, usalo igual: `blog-to-hygraph` lo crea), `priority: P2`, `batch: 4`, `origin: external`,
   `sourceIds: [] # publicar el <dd/mm/aaaa>`, `status: planned`, `blockedBy: null`.
   **Ojo: plan.yaml tiene finales de línea CRLF**: en reemplazos por regex usá `\r?\n`.

## Preflight (antes de todo)

1. `content-pipeline/plan.yaml`: el `slug` existe. Con `blockedBy` → STOP y mostrá el motivo textual.
2. La fuente de verdad existe: `$BLOG_SOURCE_OF_TRUTH` o `../autolibre-fuente-verdad-documental-amba.md` (resolvé el path absoluto).
3. Mirá `origin` (default `pipeline`). Con `origin: external` el post es una **nota externa** (escrita por el
   equipo, entra desde `content-pipeline/inbox/<slug>.md`): no hace falta que la fuente de verdad tenga entradas
   del tema y el camino cambia en los pasos 1–4 (ver "Notas externas").
4. Retomá según `status` (no rehagas pasos ya aprobados):

| status | Siguiente paso |
|---|---|
| `planned` | 1. brief (externa: 1. importar) |
| `briefed` | 2. draft |
| `drafted` / `validated` | 3. validate + fact-check |
| `fact-checked` | 4. imágenes |
| `images-ready` | 5. Hygraph |
| `hygraph-draft` / `published` | Nada: informá el `hygraphId` y terminá. Excepción: si el humano pide **actualizar** un post `published`, editá el draft, validá + fact-check (paso 3, GATE 2) y seguí con "Actualizar un post publicado" de `blog-to-hygraph` (sin imágenes; el status queda `published`). |

## Pasos

1. **Brief** → skill `blog-brief` → `content-pipeline/briefs/<slug>.yaml`. GATE 1 (checkpoint: ángulo, outline, FAQ, tablas, caveats ⚠️/🔍, CTA).
2. **Draft** → skill `blog-draft` → `content-pipeline/drafts/<slug>.md`.
3. **Validate + fact-check**
   - Skill `blog-validate`: loop ≤ 3 intentos; si sigue en rojo, STOP y reportá.
   - Agente `blog-fact-checker` (Agent tool, `subagent_type: "blog-fact-checker"`), contexto aislado. Pasale SOLO
     el path absoluto del draft y el de la fuente de verdad; nada del brief ni de esta conversación.
   - Reporte con `Bloquea: sí` → corregí el draft (reformulá o sacá el claim; ⚠️/🔍 = contradicción + opción segura),
     re-validá y volvé a correr el fact-checker. Máx. 3 vueltas. Contá con usarlas todas: en el piloto hicieron falta
     las 3 (agarra sobre-afirmaciones como "no te pueden exigir" donde la fuente dice "no es obligatorio", normas
     citadas de memoria y contradicciones mal leídas).
   - Vueltas agotadas con ítems abiertos → NO sigas corrigiendo: sacá o suavizá esos claims (la opción más segura)
     y anotalos en el reporte final.
   - **GATE 2 (checkpoint)**: registrá el reporte del fact-checker, los warnings de validate y lo `fuera de alcance`.
     Seguí: `status: fact-checked`.
4. **Imágenes** → skill `blog-images` (Nano Banana vía `npm run blog:image` + `content-pipeline/style.md`). El gasto
   de hasta 2 rondas × 2 variantes por post está pre-aprobado. **GATE 3 (checkpoint)**: elegí vos la variante que
   cumple las reglas duras → `status: images-ready`.
5. **Hygraph** → skill `blog-to-hygraph`. **GATE 4 (checkpoint)**: si las lecturas y los dry runs dan bien, escribí
   sin preguntar. Termina en DRAFT, con roundtrip y `status: hygraph-draft`.

## Notas externas (`origin: external`)

Mismo modo autónomo y mismo final (DRAFT en Hygraph, nunca publica). Cambia esto:

1. **Importar** en vez de brief + draft → skill `blog-import`: pasa `inbox/<slug>.md` a `drafts/<slug>.md` sin
   reescribir la nota. GATE 1 (checkpoint) → `status: drafted`.
2. —
3. **Validate + fact-check**: igual que arriba, pero el fact-checker corre en **modo externo**.
   - **PDFs de Fuentes oficiales**: WebFetch no extrae texto de PDFs. ANTES de lanzar el fact-checker, bajá cada
     PDF de `## Fuentes oficiales` a una carpeta propia del scratchpad y extraelo con
     `pdftotext -layout <pdf> content-pipeline/out/sources/<nombre>.txt` (`pdftotext` está en `/mingw64/bin`;
     `out/` está en `.gitignore`).
   - Prompt del agente: `externo`, el path absoluto del draft y, si hubo PDFs, una línea por PDF:
     `<URL del PDF> = <path absoluto del .txt>`. Nada más.
   - El warning `external` de validate es esperado.
   - Con `Bloquea: sí`, **no reescribas la nota del autor**: decidí vos con estas reglas y anotalo en el reporte final:
     - Un claim normativo que la norma citada no dice (p. ej. "y el freno es uno de los principales" sobre el art. 34)
       → sacá solo la parte sin respaldo, con el cambio mínimo. Si el fact-checker sugiere una palabra literal de la
       norma (p. ej. "originales"), agregala.
     - Un dato técnico de consenso del rubro, ya presentado como referencia u orientativo (p. ej. "la batería dura
       entre 3 y 5 años, como referencia") → dejalo y anotalo como "aprobado como práctica general".
     - Un monto, plazo legal, requisito u organismo sin respaldo → sacalo o suavizalo ("consultá en …") y avisá en
       el reporte final que hay que confirmarlo con el autor.
     - Una fuente que nadie pudo leer y de la que ningún claim depende → no bloquea, se queda.
4. **Imágenes**: la escena sale de `# Prompt de portada` del inbox (ver `blog-images`).
5. **Hygraph**: igual. `date` del draft = fecha de publicación de la ficha. Si el autor pidió dejarla
   programada, recordáselo al humano en el cierre: el pipeline no programa ni publica.

### Links a posts que figuran como `hygraph-draft`

Si validate avisa `links-draft` (el post linkeado figura en DRAFT en el plan), revisá si ya está online:
`curl -s -o /dev/null -w '%{http_code}' https://autolibre.ai/blog/<categoría>/<slug>`. Si da 200, el owner ya lo
publicó y el plan quedó viejo: pasalo a `status: published` en `plan.yaml` y re-validá. Si da 404, dejá el link y
avisá en el cierre que ese post tiene que publicarse antes.

## Estado

- plan.yaml es el checkpoint: actualizá `status` (y `hygraphId`) al pasar cada paso, tocando únicamente ese post.
- Salidas: `briefs/<slug>.yaml`, `drafts/<slug>.md` (versionados); `images/` y `out/` están en `.gitignore`.
- No commitees salvo que el humano lo pida (commits convencionales).

## Cierre

Un único reporte al final (es donde el owner revisa lo que decidiste solo):
- Tabla por post: fecha, post id (DRAFT), asset id, tags (marcá los creados nuevos), hashes / roundtrip.
- **Decisiones tomadas sin preguntar**: cambios al texto del autor (antes → después), claims aprobados como
  práctica general, funciones de la app no listadas en PRODUCT.md, variantes de imagen descartadas y por qué.
- Dependencias: confirmá que portada, tags y categoría de cada post están en PUBLISHED.
- Checklist para el humano: publicar en Hygraph los Posts (en la fecha
  de la ficha), previsualizar (1 `<h1>`, FAQPage en el validator de schema.org, author Organization, LCP < 2.5 s).
- Archivos sin commitear (no commitees salvo pedido).
