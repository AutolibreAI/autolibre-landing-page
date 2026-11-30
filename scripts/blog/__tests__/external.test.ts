import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parsePlan, type Plan } from "../lib/plan.ts";
import { validateDraft, type Issue } from "../lib/rules.ts";
import { fixture, testContext } from "./helpers.ts";

/**
 * Modo "nota externa" (`origin: external` en plan.yaml): notas escritas por el
 * equipo que no pasan por la fuente de verdad.
 */

const FILE = "content-pipeline/drafts/valid-full.md";

/** El plan del fixture con `valid-full` marcado como nota externa. */
function externalPlan(): Plan {
  const source = fixture("plan.yaml").replace(
    "  - slug: valid-full\n",
    "  - slug: valid-full\n    origin: external\n",
  );
  const { plan, errors } = parsePlan(source);
  if (!plan) throw new Error(errors.join("; "));
  return plan;
}

/** El draft válido sin citas a la fuente de verdad (`sourceIds: []` y sin `[src:…]`). */
function withoutSources(source: string): string {
  return source.replace(/^sourceIds:.*$/m, "sourceIds: []").replace(/\s*\[src:[^\]]+\]/g, "");
}

function validate(source: string, plan: Plan) {
  return validateDraft({ file: FILE, source, ...testContext(), plan });
}

function rules(issues: readonly Issue[]): string[] {
  return issues.map((i) => i.rule);
}

describe("plan.yaml: origin", () => {
  it("default pipeline, acepta external y rechaza otros valores", () => {
    assert.equal(externalPlan().posts[0]!.origin, "external");
    assert.equal(externalPlan().posts[1]!.origin, "pipeline");
    const { errors } = parsePlan(
      'version: 1\nposts:\n  - slug: a\n    title: "T"\n    category: c\n    priority: P1\n    sourceIds: []\n    status: planned\n    origin: mail\n',
    );
    assert.ok(errors.some((e) => /`origin` tiene que ser pipeline\|external/.test(e)), errors.join("\n"));
  });
});

describe("validateDraft: nota externa", () => {
  const draft = `${withoutSources(fixture("valid-full.md")).replace(/\n+$/, "\n")}
## Fuentes oficiales

- [Argentina.gob.ar — Ley 24.449](https://www.argentina.gob.ar/normativa)
`;

  it("sin sourceIds ni [src:] pasa, con warning `external`", () => {
    const result = validate(draft, externalPlan());
    assert.deepEqual(result.errors, [], result.errors.map((e) => e.message).join("\n"));
    assert.ok(rules(result.warnings).includes("external"));
  });

  it("el mismo draft en un post del pipeline sigue exigiendo sourceIds", () => {
    const { plan } = testContext();
    const result = validate(draft, plan);
    assert.ok(result.errors.some((e) => /`sourceIds` tiene que ser una lista no vacía/.test(e.message)));
  });

  it("sin links https en Fuentes oficiales → error `external`", () => {
    const noSources = draft.replace(/## Fuentes oficiales[\s\S]*$/, "## Fuentes oficiales\n\n- Ministerio de Transporte\n");
    const result = validate(noSources, externalPlan());
    assert.deepEqual(rules(result.errors), ["external"]);
  });

  it("si cita la fuente de verdad, se valida igual que en el pipeline", () => {
    const withBadRef = draft.replace(/^sourceIds: \[\]$/m, "sourceIds: [ZZZ-99]") + "\nDato. [src:ZZZ-99]\n";
    const result = validate(withBadRef, externalPlan());
    assert.ok(result.errors.some((e) => /\[src:ZZZ-99\] no existe/.test(e.message)));
  });

  it("los links internos siguen exigiendo posts publicados", () => {
    const result = validate(`${draft}\nMirá [esto](/blog/vtv/vtv-caba).\n`, externalPlan());
    assert.ok(result.errors.some((e) => /ese post no está publicado/.test(e.message)));
  });
});
