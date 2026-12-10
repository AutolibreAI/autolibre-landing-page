---
name: blog-images
description: >
  Genera la cover (y las inline opcionales) de un post del blog con Nano Banana (`npm run blog:image`) siguiendo
  content-pipeline/style.md, elige la variante que cumple las reglas duras y fija el alt (GATE 3 = checkpoint).
  Trigger: paso de imágenes de /blog-post, o cuando se pide "generar la portada / imágenes" de un post.
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "2.0"
---

## Precondiciones

- plan.yaml `status: fact-checked`.
- `content-pipeline/style.md` leído completo: es el contrato (prompt base, paleta, reglas duras, tamaños, alt,
  checklist). No lo reescribas acá ni lo "mejores". El script parsea el bloque ```text``` de `## Prompt base`:
  no le cambies la estructura.
- Escena: `cover.concept` de `content-pipeline/briefs/<slug>.yaml` (1 oración en inglés).
  Nota externa (`origin: external`, sin brief): sale de `# Prompt de portada` de `content-pipeline/inbox/<slug>.md`.
  Ese prompt trae el estilo completo; a `--scene` pasale SOLO lo de `Scene:` y `Setting:` (el estilo lo pone style.md).
- **Blindá la escena desde la primera ronda.** Aunque el prompt diga "seen from behind / face not visible", el modelo
  suele devolver caras de perfil, logos en la parrilla (Opel, VW) y carteles con texto. En la experiencia del
  2026-12-10, 4 de 6 variantes de la 1.ª ronda fallaron por eso y las de la 2.ª pasaron todas. Agregale a la escena:
  - Si hay una persona: "seen strictly from behind or cropped at the shoulders, head out of frame" (o "hands only").
  - Si se ve el frente del auto: "no grille badge, no visible license plate"; mejor, encuadrá solo la zona de
    trabajo ("only the wheel hub area in frame").
  - Si hay un taller de fondo: "workshop softly out of focus, no signage".
- `NANOBANANA_API_KEY` en `.env` o `.env.local` (el script los carga solo). Si falta, exit 2 → STOP y pedísela al humano.

## Flujo (Nano Banana = Gemini image API, `scripts/blog/generate-image.ts`)

1. **Costo**: es uso pago de la API de Gemini. Dentro de `/blog-post` está **pre-aprobado** hasta 2 rondas × 2
   variantes por post (decisión del owner, modo autónomo): no preguntes. Pasar de 2 rondas sí requiere preguntar.
   Con varios posts, generá todos en paralelo (un `npm run blog:image` en background por post y `wait`).
2. **Generar** (una request por variante; `--count` 1–4, default 2):
   ```bash
   npm run blog:image -- --scene "<cover.concept>" --out content-pipeline/images/<slug>-cover --count 2
   ```
   - Escribe `content-pipeline/images/<slug>-cover-1.jpg`, `-2.jpg`, … (16:9, ~1376×768; `.png` si el modelo devuelve PNG). Imprime las rutas.
   - Flags opcionales: `--model <id>` (o `NANOBANANA_MODEL`; default `gemini-3.1-flash-image`), `--aspect 16:9`.
     `npm run blog:image -- --list-models` lista los modelos de imagen disponibles.
   - "el modelo no devolvió imagen (<motivo>)" en una variante → las demás siguen; si no salió ninguna, ajustá solo la escena.
   - El prompt base de style.md se agrega solo: en `--scene` va SOLO la escena.
3. **Revisar**: abrí cada variante con Read (es una imagen: la ves) y chequeá las "Reglas duras" de style.md: sin texto,
   números, patentes, marcas, logos ni caras; solo paleta; un único acento verde; sujeto dentro del 70 % central.
   Descartá las que fallen. Si no queda ninguna, ajustá solo la escena y regenerá (máx. 2 rondas; cada ronda es gasto).
4. **Entrega** (`images/` está en `.gitignore`): la elegida → 1200×630 webp:
   ```bash
   node -e "require('sharp')(process.argv[1]).resize(1200,630,{fit:'cover'}).webp({quality:80}).toFile(process.argv[2]).then(i=>console.log(i))" content-pipeline/images/<slug>-cover-<n>.jpg content-pipeline/images/<slug>-cover.webp
   ```
   Peso objetivo < 200 KB (si pasa, bajá `quality`, no la resolución). El archivo final es `images/<slug>-cover.webp`.
5. **Alt**: redactalo con las reglas de style.md (80–125 chars, describe lo que se ve, sin "Imagen de", sin marcas
   ni datos). Escribilo en `cover.alt` del draft (y `images[].alt` si hay inline). Sin alt no se sube nada (P7).
6. Re-corré `blog-validate` (el alt cambió el draft).

## Fallback: Higgsfield

Solo si Nano Banana no está disponible y el humano lo pide. Requiere plan **Basic** o superior: el plan free bloquea
Recraft y GPT Image, y `generate_image` con `get_cost: true` NO revela esa restricción: confirmá el plan con
`show_plans_and_credits` antes de pedir el OK de gasto. Mismo prompt base + escena, 16:9, mismas reglas de revisión y la misma entrega local 1200×630 webp.

## GATE 3 (checkpoint)

Elegí vos la variante que cumple todas las reglas duras (ante dos válidas: la más fiel a la escena y con el sujeto
corrido del centro). Registrá para el reporte final: la elegida, por qué se descartaron las otras, modelo,
dimensiones/peso del webp y alt (con su largo). Después: `plan.yaml status: images-ready` y seguí.
Si tras 2 rondas ninguna cumple, frená y mostrale al owner las variantes con sus fallas.
