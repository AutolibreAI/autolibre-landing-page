import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import type { PipelineContext } from "../lib/context.ts";
import { buildPayload, buildUpdatePayload, PENDING_SEO_ID, sha256, UPDATE_FIELDS } from "../lib/payload.ts";
import { parsePlan } from "../lib/plan.ts";
import { checkCurrent, diffContentBlocks, diffUpdate, parseCurrent } from "../lib/update.ts";
import { fixture, fixturePath, loadSourcesFixture, TODAY } from "./helpers.ts";

const FILE = "content-pipeline/drafts/valid-full.md";
const POST_ID = "post-valid-full";

/** El plan de fixtures con `valid-full` ya publicado. */
function publishedPlanSource(): string {
  return fixture("plan.yaml").replace(
    "    status: drafted\n    blockedBy: null\n    hygraphId: null",
    `    status: published\n    blockedBy: null\n    hygraphId: ${POST_ID}\n    updatedAt: 2026-11-27`,
  );
}

function publishedContext(): PipelineContext {
  const { plan, errors } = parsePlan(publishedPlanSource());
  assert.deepEqual(errors, []);
  return { plan: plan!, sources: loadSourcesFixture(), today: TODAY };
}

function buildUpdate(seoId?: string | null, id = POST_ID, context = publishedContext()) {
  return buildUpdatePayload({ file: FILE, source: fixture("valid-full.md"), context, id, seoId });
}

describe("buildUpdatePayload", () => {
  it("arma updatePost solo con campos de contenido y seo.update por id", () => {
    const { payload, errors } = buildUpdate("seo-1");
    assert.deepEqual(errors, []);
    assert.ok(payload);
    assert.equal(payload.mode, "update");
    assert.deepEqual(payload.pending, []);
    assert.equal(payload.variables.id, POST_ID);
    const data = payload.variables.data;
    assert.deepEqual(Object.keys(data), [...UPDATE_FIELDS]);
    for (const forbidden of ["slug", "date", "category", "tags", "coverImage", "author", "stage"]) {
      assert.equal(forbidden in data, false, `no debe tocar ${forbidden}`);
    }
    assert.deepEqual(data.seo, {
      update: {
        where: { id: "seo-1" },
        data: {
          metaTitle: "Papeles para circular en AMBA",
          metaDescription:
            "Qué documentos tenés que llevar para manejar en CABA y Provincia: licencia, cédula, seguro y DNI, en papel o en el celular.",
        },
      },
    });
    assert.match(payload.mutation, /updatePost\(where: \{ id: \$id \}, data: \$data\)/);
    assert.doesNotMatch(payload.mutation, /publish/i);
  });

  it("mismo esquema de hash que el create: content y contentHash idénticos", () => {
    const update = buildUpdate("seo-1").payload!;
    const create = buildPayload({
      file: FILE,
      source: fixture("valid-full.md"),
      context: publishedContext(),
    }).payload!;
    assert.deepEqual(update.variables.data.content, create.variables.data.content);
    assert.equal(update.contentHash, create.contentHash);
    assert.equal(update.hash, sha256(update.variables.data));
  });

  it("sin seoId leído: marcador + pending; con null: crea el Seo", () => {
    const pending = buildUpdate(undefined).payload!;
    assert.deepEqual(pending.pending, ["seoId"]);
    assert.deepEqual((pending.variables.data.seo as { update: { where: unknown } }).update.where, { id: PENDING_SEO_ID });
    const create = buildUpdate(null).payload!;
    assert.deepEqual(Object.keys(create.variables.data.seo as object), ["create"]);
    assert.equal(create.seoId, null);
  });

  it("frena si el post no está published en plan.yaml o el id no es el hygraphId", () => {
    const drafted = parsePlan(fixture("plan.yaml")).plan!;
    const notPublished = buildUpdate("seo-1", POST_ID, { plan: drafted, sources: loadSourcesFixture(), today: TODAY });
    assert.equal(notPublished.payload, null);
    assert.match(notPublished.errors[0]!.message, /status: published/);
    const otherId = buildUpdate("seo-1", "otro-id");
    assert.equal(otherId.payload, null);
    assert.match(otherId.errors[0]!.message, /no coincide con el hygraphId/);
  });

  it("el update no exige cover.assetId (no toca la cover)", () => {
    const res = buildUpdatePayload({
      file: FILE,
      source: fixture("valid-full.md").replace("  assetId: asset-cover-1\n", ""),
      context: publishedContext(),
      id: POST_ID,
      seoId: "seo-1",
    });
    assert.deepEqual(res.errors, []);
  });
});

describe("plan.yaml updatedAt", () => {
  it("acepta YYYY-MM-DD y rechaza otra cosa", () => {
    assert.equal(publishedContext().plan.posts[0]!.updatedAt, "2026-11-27");
    const bad = parsePlan(publishedPlanSource().replace("updatedAt: 2026-11-27", "updatedAt: ayer"));
    assert.match(bad.errors.join("\n"), /`updatedAt` tiene que ser una fecha/);
  });
});

describe("lectura actual + diff", () => {
  const raw = { children: [{ type: "paragraph", children: [{ text: "Viejo" }] }] };
  const current = (over: Record<string, unknown> = {}) =>
    parseCurrent({
      data: {
        published: {
          id: POST_ID,
          slug: "valid-full",
          stage: "PUBLISHED",
          updatedAt: "2026-10-01T10:00:00Z",
          title: "Título viejo",
          excerpt: "Excerpt viejo",
          reviewedAt: "2026-09-30",
          sourceIds: ["DOC-01"],
          seo: { id: "seo-1", metaTitle: "Meta vieja", metaDescription: "Desc vieja" },
          content: { raw },
        },
        draft: {
          id: POST_ID,
          slug: "valid-full",
          stage: "DRAFT",
          updatedAt: "2026-10-01T10:00:00Z",
          seo: { id: "seo-1" },
          content: { raw },
          ...over,
        },
      },
    });

  it("OK cuando coincide: devuelve el seoId del DRAFT", () => {
    assert.deepEqual(checkCurrent(current(), { id: POST_ID, slug: "valid-full" }), { errors: [], seoId: "seo-1" });
  });

  it("STOP si el slug no coincide o el DRAFT tiene cambios sin publicar", () => {
    const slug = checkCurrent(current({ slug: "otro" }), { id: POST_ID, slug: "valid-full" });
    assert.match(slug.errors.join("\n"), /no se cambia el slug/);
    const newer = checkCurrent(current({ updatedAt: "2026-11-01T10:00:00Z" }), { id: POST_ID, slug: "valid-full" });
    assert.match(newer.errors.join("\n"), /cambios sin publicar/);
    const content = checkCurrent(current({ content: { raw: { children: [] } } }), { id: POST_ID, slug: "valid-full" });
    assert.match(content.errors.join("\n"), /content distinto/);
    const unpublished = checkCurrent({ published: null, draft: current().draft }, { id: POST_ID, slug: "valid-full" });
    assert.match(unpublished.errors.join("\n"), /no tiene versión PUBLISHED/);
  });

  it("diff campo por campo contra lo publicado", () => {
    const payload = buildUpdate("seo-1").payload!;
    const rows = diffUpdate(payload, current().published!);
    const byField = Object.fromEntries(rows.map((r) => [r.field, r]));
    assert.equal(byField.title!.before, "Título viejo");
    assert.equal(byField.title!.changed, true);
    assert.equal(byField.reviewedAt!.changed, false);
    assert.equal(byField["seo.metaTitle"]!.after, "Papeles para circular en AMBA");
    assert.equal(byField["content (sha256)"]!.changed, true);
    const lines = diffContentBlocks(raw, payload.variables.data.content);
    assert.match(lines[0]!, /^bloques: 1 publicados → \d+ nuevos$/);
    assert.match(lines.join("\n"), /- \[paragraph\] Viejo/);
  });
});

describe("CLI build-payload --update", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const run = (args: string[]) =>
    spawnSync(
      process.execPath,
      ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", path.join(root, "scripts/blog/build-payload.ts"), ...args],
      { encoding: "utf8", cwd: root },
    );

  it("sin --current sale con 3 y marcador; con --current escribe <slug>.update.json y el diff", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "blog-update-"));
    try {
      const plan = path.join(dir, "plan.yaml");
      writeFileSync(plan, publishedPlanSource());
      const common = ["--plan", plan, "--sources", fixturePath("sources.md"), "--today", TODAY, "--out", dir];

      const pending = run([fixturePath("valid-full.md"), "--update", ...common]);
      assert.equal(pending.status, 3, pending.stderr);
      const a = JSON.parse(readFileSync(path.join(dir, "valid-full.update.json"), "utf8"));
      assert.deepEqual(a.pending, ["seoId"]);
      assert.equal(a.id, POST_ID);

      const currentFile = path.join(dir, "current.json");
      writeFileSync(
        currentFile,
        JSON.stringify({
          published: { id: POST_ID, slug: "valid-full", updatedAt: "2026-10-01T10:00:00Z", seo: { id: "seo-9" }, content: { raw: { children: [] } } },
          draft: { id: POST_ID, slug: "valid-full", updatedAt: "2026-10-01T10:00:00Z", seo: { id: "seo-9" }, content: { raw: { children: [] } } },
        }),
      );
      const ok = run([fixturePath("valid-full.md"), "--update", "--current", currentFile, ...common]);
      assert.equal(ok.status, 0, ok.stderr);
      assert.match(ok.stdout, /diff contra lo PUBLICADO/);
      const b = JSON.parse(readFileSync(path.join(dir, "valid-full.update.json"), "utf8"));
      assert.deepEqual(b.pending, []);
      assert.equal(b.seoId, "seo-9");
      assert.equal(b.contentHash, a.contentHash);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
