/**
 * Arma el payload de `createPost` de un draft validado y lo escribe en
 * `content-pipeline/out/<slug>.json` (mutation + variables + hashes).
 *
 *   node scripts/blog/build-payload.ts content-pipeline/drafts/<slug>.md
 *     [--category-id <id>] [--tag-ids <id,id>] [--out <dir>]
 *     [--plan <plan.yaml>] [--sources <fuente.md>] [--today YYYY-MM-DD]
 *
 * Corre `validate` primero: si hay errores no escribe nada y sale con 1. La
 * cover (y las imágenes inline) tienen que tener `assetId` en el frontmatter.
 * Sin `--category-id`/`--tag-ids`, las relaciones se conectan por `slug`.
 *
 * Modo update (post YA publicado, status `published` + `hygraphId` en plan.yaml):
 *
 *   node scripts/blog/build-payload.ts content-pipeline/drafts/<slug>.md --update
 *     [--current <respuesta de CURRENT_POST_QUERY.json>] [--id <postId>] [--out <dir>]
 *
 * Escribe `<out>/<slug>.update.json` con `updatePost` (solo title, excerpt,
 * reviewedAt, sourceIds, seo y content). Con `--current` toma el id del Seo de
 * esa lectura, frena si el slug/id no coinciden o si el DRAFT tiene cambios sin
 * publicar, e imprime el diff contra lo publicado. Sin `--current` deja el id
 * del Seo como marcador (`pending: ["seoId"]`) y sale con 3: no se manda.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ContextError, loadContext, parseArgs, stringFlag, type PipelineContext } from "./lib/context.ts";
import { buildPayload, buildUpdatePayload } from "./lib/payload.ts";
import { findPost } from "./lib/plan.ts";
import { formatIssues } from "./lib/rules.ts";
import { REPO_ROOT } from "./lib/sources.ts";
import { checkCurrent, diffContentBlocks, diffUpdate, formatDiff, parseCurrent } from "./lib/update.ts";

function main(): number {
  const { positional, flags } = parseArgs(process.argv.slice(2), ["update"]);
  const file = positional[0];
  if (!file) {
    console.error(
      "uso: node scripts/blog/build-payload.ts <draft.md> [--category-id <id>] [--tag-ids <id,id>] [--out <dir>]\n" +
        "     node scripts/blog/build-payload.ts <draft.md> --update [--current <current.json>] [--id <postId>] [--out <dir>]",
    );
    return 2;
  }

  const draftPath = path.resolve(file);
  let context;
  try {
    context = loadContext({
      planPath: stringFlag(flags, "plan"),
      sourcesPath: stringFlag(flags, "sources"),
      today: stringFlag(flags, "today"),
    });
  } catch (err) {
    if (err instanceof ContextError) {
      console.error(err.message);
      return 2;
    }
    throw err;
  }

  const outDir = path.resolve(stringFlag(flags, "out") ?? path.join(REPO_ROOT, "content-pipeline", "out"));
  if (flags.has("update")) return update(file, draftPath, context, flags, outDir);

  const tagIdsFlag = stringFlag(flags, "tag-ids");
  const result = buildPayload({
    file: draftPath,
    source: readFileSync(draftPath, "utf8"),
    context,
    relations: {
      categoryId: stringFlag(flags, "category-id"),
      tagIds: tagIdsFlag ? tagIdsFlag.split(",").map((id) => id.trim()).filter(Boolean) : undefined,
    },
  });

  if (!result.payload) {
    console.error(formatIssues({ errors: result.errors, warnings: result.validation.warnings }, file));
    return 1;
  }

  mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${result.payload.slug}.json`);
  writeFileSync(outFile, `${JSON.stringify(result.payload, null, 2)}\n`, "utf8");

  if (result.validation.warnings.length > 0) {
    console.log(formatIssues({ errors: [], warnings: result.validation.warnings }, file));
  }
  console.log(`payload: ${path.relative(process.cwd(), outFile)}`);
  console.log(`hash: ${result.payload.hash}`);
  console.log(`contentHash: ${result.payload.contentHash}`);
  console.log(`faq: ${result.payload.faqCount} pregunta(s)`);
  return 0;
}

function update(
  file: string,
  draftPath: string,
  context: PipelineContext,
  flags: Map<string, string | true>,
  outDir: string,
): number {
  const source = readFileSync(draftPath, "utf8");
  const slug = path.basename(draftPath, ".md");
  const id = stringFlag(flags, "id") ?? findPost(context.plan, slug)?.hygraphId ?? null;
  if (!id) {
    console.error(`"${slug}" no tiene hygraphId en plan.yaml (y no se pasó --id): no hay post que actualizar`);
    return 1;
  }

  const currentFile = stringFlag(flags, "current");
  let current = null;
  let seoId: string | null | undefined;
  if (currentFile) {
    if (!existsSync(currentFile)) {
      console.error(`no existe ${currentFile}`);
      return 2;
    }
    current = parseCurrent(JSON.parse(readFileSync(currentFile, "utf8")));
    const check = checkCurrent(current, { id, slug });
    if (check.errors.length > 0) {
      console.error(`STOP (lectura actual de Hygraph):\n- ${check.errors.join("\n- ")}`);
      return 1;
    }
    seoId = check.seoId;
  }

  const result = buildUpdatePayload({ file: draftPath, source, context, id, seoId });
  if (!result.payload) {
    console.error(formatIssues({ errors: result.errors, warnings: result.validation.warnings }, file));
    return 1;
  }

  mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${result.payload.slug}.update.json`);
  writeFileSync(outFile, `${JSON.stringify(result.payload, null, 2)}\n`, "utf8");

  if (result.validation.warnings.length > 0) {
    console.log(formatIssues({ errors: [], warnings: result.validation.warnings }, file));
  }
  console.log(`payload (update): ${path.relative(process.cwd(), outFile)}`);
  console.log(`id: ${result.payload.id}`);
  console.log(`seoId: ${result.payload.seoId ?? "(sin Seo: se crea)"}`);
  console.log(`hash: ${result.payload.hash}`);
  console.log(`contentHash: ${result.payload.contentHash}`);
  console.log(`faq: ${result.payload.faqCount} pregunta(s)`);

  if (current?.published) {
    console.log("\ndiff contra lo PUBLICADO:");
    console.log(
      formatDiff(
        diffUpdate(result.payload, current.published),
        diffContentBlocks(current.published.content?.raw, result.payload.variables.data.content),
      ),
    );
  }

  if (result.payload.pending.length > 0) {
    console.error(
      `\nPENDIENTE: ${result.payload.pending.join(", ")}. Este payload NO se manda a Hygraph: leé el post con ` +
        "CURRENT_POST_QUERY, guardá la respuesta y regenerá con --current <archivo>.",
    );
    return 3;
  }
  return 0;
}

process.exitCode = main();
