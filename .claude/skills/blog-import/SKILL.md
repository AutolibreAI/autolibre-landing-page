---
name: blog-import
description: >
  Convierte una nota externa del blog (escrita por el equipo, p. ej. las que manda Nicolás por mail) de
  content-pipeline/inbox/<slug>.md al draft del pipeline (content-pipeline/drafts/<slug>.md) sin reescribir el
  contenido (GATE 1 = checkpoint en modo autónomo). Reemplaza a blog-brief + blog-draft en los posts con `origin: external`.
  Trigger: paso 1 de /blog-post cuando el post tiene `origin: external`, o cuando se pide "importar la nota <slug>".
license: Apache-2.0
metadata:
  author: autolibre
  version: "1.0"
---

## Qué es una nota externa

Un post de `plan.yaml` con `origin: external`. El texto ya viene escrito y revisado por su autor. No sale de la
fuente de verdad: `sourceIds` queda `[]` y no lleva `[src:ID]`. El respaldo de los datos son los links de
`## Fuentes oficiales` de la propia nota (validate exige al menos uno https).

**No reescribas la nota.** El trabajo es pasarla al formato del pipeline. Cualquier cambio de contenido lo decide
el humano en el GATE 1.

## Entradas

- `content-pipeline/plan.yaml` → el post por `slug` (`origin: external`, category, tags, status, blockedBy).
- `content-pipeline/inbox/<slug>.md`, con tres secciones `#`:
  - `# Ficha`: tabla con fecha de publicación, título, slug, categoría, tags, excerpt, metaTitle, metaDescription y portada.
  - `# Prompt de portada (Nano Banana)`: el prompt completo que mandó el autor.
  - `# Nota`: el cuerpo, ya en el subset Markdown del pipeline.
- `PRODUCT.md` → "Capabilities and Constraints": qué funciones de la app se pueden mencionar.

Sin archivo en `inbox/` → buscá el mail en Gmail y armalo (paso 0 de `blog-post`). Solo si no hay mail, pedí la nota.

Dentro de `/blog-post` corre en **modo autónomo**: el GATE 1 es un checkpoint (registrás y seguís), no una parada.

## Reglas duras

- `blockedBy` con texto → STOP y mostrá el motivo.
- El slug, la categoría y los tags del draft son los de `plan.yaml`. Si la ficha dice otra cosa, frená y preguntá.
- Copiá el cuerpo de `# Nota` tal cual. Solo se permiten estos cambios, y todos van a la lista del GATE 1:
  1. **Formato**: lo que el validador rechace del subset (HTML, comentarios `<!-- -->`, viñetas `*`, etc.).
     Los comentarios `<!-- … -->` del inbox son notas para vos: leelos, aplicalos y sacalos del draft.
  2. **Links internos**: tienen que apuntar a `/blog/<categoría>/<slug>` de un post de `plan.yaml`.
     Si el destino no existe en el plan, dejá el texto sin link. Si existe pero no está `published`, no lo
     saques: chequeá si ya está online (ver "Links a posts que figuran como `hygraph-draft`" en `blog-post`) y,
     si no lo está, anotalo para el cierre (publicar en orden de fecha).
     Gmail rompe los links internos (`<javascript:void(0);>`): se resuelven por el texto del ancla.
  3. **metaTitle**: validate exige ≤ 48 caracteres (el layout agrega la marca). Si el de la ficha es más largo,
     proponé el recorte mínimo que conserve la keyword y mostrá el original.
- No agregues `[src:]`, ni datos, ni secciones. No cambies montos, plazos ni normas.

## Funciones de la app (CTA)

Marcá cada oración que mencione algo que hace AutoLibre y comparala con las capacidades de `PRODUCT.md`:

- `ok`: figura en Capabilities (documentación, vencimientos incluida la licencia con aviso push, historial,
  diagnóstico OBD2, talleres, pedidos de presupuesto de Talleres/Seguros/Multas/Repuestos, deuda de patente y
  turnos de VTV, varios autos, gratis).
- `ok por precedente`: pedir grúa o asistencia desde la app (aprobado por el owner en testigos, check engine,
  antes de la ruta, batería y no arranca, 2026-12).
- `a confirmar`: no figura y no tiene precedente (p. ej. informe de dominio, verificación precompra). No la borres:
  dejala y listala en el reporte final para que el owner la confirme con producto.

## Formato del draft (`content-pipeline/drafts/<slug>.md`)

```yaml
---
title: "<Título de la ficha>"
slug: <slug>
metaTitle: "<≤ 48 caracteres>"
metaDescription: "<de la ficha>"
excerpt: "<de la ficha>"
category: <de plan.yaml>
tags: [<de plan.yaml>]
date: YYYY-MM-DD               # fecha de publicación de la ficha
reviewedAt: YYYY-MM-DD         # hoy
sourceIds: []                  # nota externa: no cita la fuente de verdad
cover:
  file: images/<slug>-cover.webp
  alt: "<provisorio, 80–125 caracteres, describe la escena del prompt; blog-images lo ajusta>"
images: []
---

<cuerpo de # Nota>
```

## Flujo

1. Preflight: el post existe en plan, `origin: external`, sin `blockedBy`, status `planned`; existe `inbox/<slug>.md`.
2. Escribí el draft con las reglas de arriba.
3. Corré `blog-validate` (loop ≤ 3, solo cambios de formato). El warning `external` es esperado.
4. **GATE 1 (importación, checkpoint)**: registrá para el reporte final el frontmatter, los cambios contra la nota
   original (formato, links, metaTitle) o "sin cambios", los links internos (resueltos, sacados, esperando
   publicación), las funciones de la app (`ok` / `ok por precedente` / `a confirmar`) y el resultado de validate.
   Corriendo suelto (fuera de `/blog-post`), mostralo y esperá el sí.
5. `status: drafted` en plan.yaml (tocá solo ese campo de ese post). Sigue el paso 3 de `blog-post`
   (validate + fact-check en modo externo).
