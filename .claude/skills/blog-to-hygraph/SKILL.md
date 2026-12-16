---
name: blog-to-hygraph
description: >
  Sube un post validado y fact-checkeado del blog a Hygraph como DRAFT: resuelve IDs, crea el Asset de la cover
  (upload presignado a S3), arma el payload con build-payload, dry_run → escritura real con el mismo payload y
  roundtrip por hash. También actualiza un post YA publicado (updatePost al DRAFT del mismo entry, solo campos de
  contenido). Nunca publica. Trigger: último paso de /blog-post, o cuando se pide "subir / cargar el post a Hygraph"
  o "actualizar / refrescar un post publicado en Hygraph".
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "2.0"
---

## Constantes

- Tool: `mcp__claude_ai_Hygraph_MCP__execute_graphql` con `project: "cmtyo12sl01cp07w0ym4p6a5a"`, `environment: "master"` en CADA llamada.
- Payload: `content-pipeline/out/<slug>.json` (`mutation`, `variables`, `hash`, `contentHash`, `faqCount`), lo genera `scripts/blog/build-payload.ts`.
  El de update de un post publicado va aparte: `content-pipeline/out/<slug>.update.json` (ver "Actualizar un post publicado").
- Cover: el archivo local `content-pipeline/images/<slug>-cover.webp` (1200×630) elegido en el GATE 3. No hace falta URL pública.
- Permitidas además de las del flujo: `createTag` (ver paso 2). El resto de los `create*` sigue prohibido.

## Prohibido (sin excepción)

- `publish_entry`, `publishPost` o publicar un Post por cualquier vía. El Post lo publica el humano, en Hygraph.
  Excepción (decisión del owner, 2026-12-16): `publishAsset`, `publishTag` y `publishCategory` **sí**, pero solo para
  lo que usa el post que se está cargando (ver paso 11). Un post nunca puede salir sin su portada o sin sus tags.
- `updatePost` **solo** a través del flujo "Actualizar un post publicado" (abajo; aprobado por el owner el 2026-11-27),
  con el payload de `npm run blog:payload -- … --update`. Cualquier otro `update*` (Asset, Category, Tag, o un
  `updatePost` armado a mano), `update_entry`, `delete*`, `create_entry`, `upsert*`: prohibido (usamos
  `execute_graphql` para paridad dry_run/real).
- Sobrescribir un slug existente. Varias mutations o aliases en una misma llamada (Hygraph devuelve 429
  "concurrent operations limit exceeded"): **una mutation por llamada, de a una**.
- Editar el JSON de `out/` a mano. Si algo está mal, se corrige el draft y se regenera.

## Flujo

**A. Lecturas (sin escribir nada)**

1. Precondiciones: plan.yaml `status: images-ready`, sin `blockedBy`; `npm run blog:validate -- content-pipeline/drafts/<slug>.md` en exit 0;
   existe `content-pipeline/images/<slug>-cover.webp` y hay `cover.alt`.
2. Slug duplicado + relaciones, en UNA query:
   ```graphql
   query Pre($slug: String!, $cat: String!, $tags: [String!]) {
     posts(where: {slug: $slug}, stage: DRAFT) { id stage }
     categories(where: {slug: $cat}, stage: DRAFT) { id slug }
     tags(where: {slug_in: $tags}, stage: DRAFT) { id slug }
   }
   ```
   - `posts` no vacío → **STOP** (slug duplicado, informá el id).
   - Categoría ausente → STOP e informá cuál falta (la crea el humano).
   - Tag ausente → **lo creás vos** en DRAFT (decisión del owner, 2026-12-10: "ya venís creando tags y yo luego los
     voy publicando"; así nacieron `transferencia` el 05/12 y `bateria` el 10/12). Nombre visible con tildes y
     mayúscula inicial, slug sin tildes. Primero con `dry_run: true` y después real, una mutation por llamada:
     ```graphql
     mutation { createTag(data: {name: "<Nombre>", slug: "<slug>"}) { id slug name stage } }
     ```
     Anotalo en el reporte final y publicalo en el paso 11.
   - **Hygraph devuelve los tags en otro orden**: armá `tagIds` en el orden de `tags` del frontmatter.
     Los IDs de engram (`sdd/blog-content-pipeline/decisions-2`) son solo referencia: manda la query.
3. Dry run del Asset (valida input y selección; no persiste nada ni devuelve datos de upload útiles):
   ```graphql
   mutation CreateAsset($data: AssetCreateInput!) {
     createAsset(data: $data) {
       id altText
       upload {
         status expiresAt
         requestPostData { url date key signature algorithm policy credential securityToken }
         error { code message }
       }
     }
   }
   ```
   `variables: {data: {fileName: "<slug>-cover.webp", altText: "<cover.alt>"}}` (sin `uploadUrl`), `dry_run: true`.
   `altText` vacío → STOP (P7).

**B. GATE 4 (checkpoint)** — Dentro de `/blog-post` (modo autónomo): si el slug está libre, la categoría existe, los
tags existen o se crearon y el dry run del Asset dio bien, **seguí a escribir sin preguntar** y registrá esos datos
para el reporte final. Corriendo suelto (fuera de `/blog-post`), mostralos y esperá el sí antes de escribir.

**C. Escritura**

4. `createAsset` real con la misma mutation y variables. Guardá `id` y `upload.requestPostData`.
5. **Upload presignado, ENSEGUIDA** (los datos vencen en `upload.expiresAt`; si vencieron, el Asset queda huérfano → reportalo):
   ```bash
   curl -sS -o /dev/null -w "%{http_code}\n" -X POST "<requestPostData.url>" \
     --form-string "X-Amz-Date=<date>" --form-string "key=<key>" --form-string "X-Amz-Signature=<signature>" \
     --form-string "X-Amz-Algorithm=<algorithm>" --form-string "policy=<policy>" \
     --form-string "X-Amz-Credential=<credential>" --form-string "X-Amz-Security-Token=<securityToken>" \
     -F "file=@content-pipeline/images/<slug>-cover.webp"
   ```
   - Los valores van con `--form-string` (literal: el token trae `+`, `/` y `=`); solo `file` va con `-F`.
   - Con varios posts: createAsset y upload de cada uno **seguidos** (los datos vencen), un post por vez.
   - Los campos van con esos nombres exactos y `file` **último** (S3 ignora lo que venga después del archivo).
   - Esperado: `204`. Otro código → STOP sin crear el Post; mostrá el body de S3 (sacá `-o /dev/null`) y reportá el Asset huérfano.
6. Poll: `query A($id: ID!) { asset(where: {id: $id}, stage: DRAFT) { id url width height altText upload { status error { code message } } } }`
   hasta `upload.status = ASSET_UPLOAD_COMPLETE` (máx. ~10 consultas espaciadas). `upload.error` o timeout → STOP
   sin crear el Post (`coverImage` es requerido) y reportá el Asset huérfano para que el humano lo borre.
7. Escribí `cover.assetId: <id>` en el frontmatter del draft y generá el payload:
   ```bash
   npm run blog:payload -- content-pipeline/drafts/<slug>.md --category-id <categoryId> --tag-ids <id1,id2,...>
   ```
   Exit ≠ 0 → STOP con los errores. Anotá `hash`, `contentHash` y `faq` que imprime.
   Para pasar el payload al MCP, imprimí las variables con
   `node -e 'const o=require("./content-pipeline/out/<slug>.json");console.log(JSON.stringify(o.variables))'`
   y copiá ese JSON tal cual a `variables`. En la selección del `createPost` alcanza con `id slug stage`: el
   contenido se verifica en el roundtrip (así no se duplica todo el cuerpo en la respuesta).
8. `execute_graphql` con `query = out.mutation`, `variables = out.variables`, `dry_run: true`. Error → STOP y mostrá el error GraphQL.
9. La MISMA llamada (mismo `query` y `variables`, leídos del mismo archivo) con `dry_run: false`. Si falla, un único
   reintento solo si el error es transitorio (429/5xx) y después de verificar con la query del paso 2 que el slug sigue libre.
   Confirmá `stage: "DRAFT"` en la respuesta y guardá el `id`.
10. **Roundtrip**:
    - Con `HYGRAPH_TOKEN` (Permanent Auth Token con lectura en DRAFT) y `HYGRAPH_ENDPOINT` en `.env`/`.env.local`:
      ```bash
      npm run blog:roundtrip -- <slug> --id <postId>
      ```
      Lee `post(where:{id}, stage: DRAFT){ content { raw } }` por la Content API, guarda `out/<slug>.roundtrip.json`
      y compara el sha256 con `contentHash`. Exit 0 = coinciden · 1 = difieren (o error de la API) · 2 = falta token/uso.
    - Exit 2 (sin token; hoy `.env` NO tiene `HYGRAPH_TOKEN`, así que es el caso normal): una sola query por MCP
      para todos los posts recién creados:
      `posts(where: {id_in: [...]}, stage: DRAFT) { id slug stage date title seo { metaTitle } category { slug } tags { slug } coverImage { id } content { text } }`.
      Compará `content.text` contra el draft (headings, párrafos, filas de tablas, FAQ, el texto de los links) y
      los metadatos contra el payload. Reportalo como **"roundtrip no automatizado (verificado por texto)"**.
    - Difieren → avisá con el diff relevante y dejá el DRAFT sin tocar (no se "arregla" con update).
11. **Publicar las dependencias** (siempre, antes de dar el post por listo). Leé qué le falta:
    ```graphql
    query Deps($id: ID!) {
      post(where: {id: $id}, stage: DRAFT) {
        coverImage { id fileName altText documentInStages(stages: [PUBLISHED]) { id } }
        category { id slug documentInStages(stages: [PUBLISHED]) { id } }
        tags { id slug documentInStages(stages: [PUBLISHED]) { id } }
        content { references { __typename ... on Asset { id documentInStages(stages: [PUBLISHED]) { id } } } }
      }
    }
    ```
    - `documentInStages` vacío = sin publicar → `publishAsset` / `publishTag` / `publishCategory`
      (`where: {id}, to: PUBLISHED`), una mutation por llamada.
    - Antes de publicar una portada que no generó este pipeline, **mirala**: el post del aceite tenía un ícono
      "No photo" de iStock. Un relleno no se publica: avisale al owner.
    - Repetí la query: nada puede quedar vacío. La respuesta de `publish*` no alcanza como prueba (devuelve stage DRAFT).
    - Si algo queda sin publicar → STOP: avisá que **ese post no se puede publicar todavía** y por qué.
12. plan.yaml: `status: hygraph-draft`, `hygraphId: <post id>` (solo esos campos).

## Actualizar un post publicado

Para refrescar un post que ya está `published` (p. ej. reescritura por CTR o un dato que cambió). Escribe en el stage
**DRAFT** del MISMO entry: lo publicado sigue online sin cambios hasta que el humano publique. No es un post nuevo:
no hay Asset, ni `createPost`, ni GATE 3.

- **Toca solo**: `title`, `excerpt`, `reviewedAt`, `sourceIds`, `seo` (metaTitle/metaDescription) y `content`.
- **No toca nunca**: `slug`, `date`, `category`, `tags`, `coverImage`, `author`, stage. Si hay que cambiar alguno de
  esos, no es este flujo: STOP y avisale al humano.
- Payload: `content-pipeline/out/<slug>.update.json` (`mode: "update"`, `id`, `seoId`, `hash`, `contentHash`, `faqCount`,
  `pending`, `mutation`, `variables: {id, data}`). Mismo esquema de hash que el create (sha256 del JSON canónico de
  `data` y de `content`). No pisa `out/<slug>.json` (el del create original).
- `Seo` es un **componente**: el existente se modifica con `seo: { update: { where: { id: <seoId> }, data } }` y ese
  `where` es obligatorio, por eso hay que LEER el id antes de armar el payload. Si el post no tiene Seo → `create`.
- `pending` no vacío (p. ej. `["seoId"]`, el id quedó como `__PENDIENTE_LEER_SEO_ID_DE_HYGRAPH__`) → ese payload
  **no se manda**, ni en dry_run. El CLI sale con 3.

**A. Precondiciones (sin tocar Hygraph)**

1. plan.yaml: `status: published`, `hygraphId` con el id del entry, sin `blockedBy`.
2. El draft `content-pipeline/drafts/<slug>.md` actualizado, con `npm run blog:validate -- content-pipeline/drafts/<slug>.md`
   en exit 0 y el fact-check aprobado en el GATE 2 (mismo loop que un post nuevo).

**B. Lectura del estado actual (solo lectura)**

3. `execute_graphql` (sin `dry_run`, es una query) con `variables: {id: <hygraphId>}` y la query `CURRENT_POST_QUERY`
   de `scripts/blog/lib/update.ts` (copiala de ahí, no la reescribas):
   ```graphql
   query CurrentPost($id: ID!) {
     published: post(where: { id: $id }, stage: PUBLISHED) {
       id slug stage updatedAt publishedAt title excerpt reviewedAt sourceIds
       seo { id metaTitle metaDescription } content { raw }
     }
     draft: post(where: { id: $id }, stage: DRAFT) { id slug stage updatedAt seo { id } content { raw } }
   }
   ```
4. Guardá la respuesta TAL CUAL (sin reformatear valores) en `content-pipeline/out/<slug>.current.json`.
5. `npm run blog:payload -- content-pipeline/drafts/<slug>.md --update --current content-pipeline/out/<slug>.current.json`
   - Toma el id de `hygraphId` y el `seoId` del DRAFT leído. **STOP (exit 1)** si: no hay versión PUBLISHED, el id o el
     **slug** de Hygraph no coinciden con el draft, o el DRAFT ya tiene cambios sin publicar (updatedAt del DRAFT
     posterior al de PUBLISHED, o content distinto): no se pisan cambios ajenos; que el humano los publique o descarte.
   - Exit 0 → imprime `hash`, `contentHash`, `seoId` y el **diff campo por campo contra lo publicado** (+ bloques del
     content que cambian).

**C. 🛑 GATE 4 (update)** — Mostrá: id, slug (igual en Hygraph y en el draft), seoId, la mutation exacta
(`out.mutation`) y el diff completo. Aclarale que queda como cambios sin publicar en el DRAFT del mismo entry.
Sin un "sí" explícito no se escribe NADA.

**D. Escritura (después del sí)**

6. `execute_graphql` con `query = out.mutation`, `variables = out.variables` del `.update.json`, `dry_run: true`.
   Error → STOP con el error GraphQL.
7. La MISMA llamada con `dry_run: false`. Un único reintento solo ante 429/5xx, y antes de reintentar repetí el paso 3
   para confirmar que nada cambió. Verificá en la respuesta: `id` = hygraphId, `slug` igual, `stage: "DRAFT"`,
   `seo.id` = seoId.
8. **Roundtrip del DRAFT**:
   - Con `HYGRAPH_TOKEN`: `npm run blog:roundtrip -- <slug> --id <hygraphId> --update`.
   - Sin token: `execute_graphql` con `ROUNDTRIP_QUERY` (`scripts/blog/lib/roundtrip.ts`, lee `stage: DRAFT`) y
     `variables: {id}`; guardá la respuesta tal cual en `content-pipeline/out/<slug>.update.roundtrip.json` y corré
     `npm run blog:roundtrip -- <slug> --id <hygraphId> --update --response content-pipeline/out/<slug>.update.roundtrip.json`.
   - Exit 0 = el `content.raw` del DRAFT coincide con `contentHash`. Difieren → reportá el diff y no "arregles" con otro update.
9. plan.yaml: queda `status: published` y el mismo `hygraphId` (no lo bajes de estado: rompe la validación de los posts
   que linkean a este). Agregá `updatedAt: <YYYY-MM-DD>` (fecha del update a DRAFT; el validador lo acepta).
10. **Nunca publiques.** Avisale al owner: el entry `<hygraphId>` tiene cambios sin publicar en DRAFT; que los
    previsualice (1 `<h1>`, FAQPage, metaTitle/metaDescription nuevos) y publique el Post en Hygraph. La cover no cambió.

## Reporte final

Post id + stage DRAFT, asset id (+ código del upload y status final), hashes (payload/contentHash/roundtrip o
"roundtrip no automatizado"), faqCount, warnings de validate. Recordale al humano: previsualizar (1 `<h1>`, FAQPage
en el validator de schema.org, author Organization, LCP), y **publicar él** el Post en Hygraph. Confirmale que la portada,
los tags y la categoría ya están publicados (paso 11).
