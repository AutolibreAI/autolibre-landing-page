import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  normalizeSealCode,
  parseSealRedemptionResponse,
  parseSeals,
  sendableSealCode,
  sendableUtm,
  withSeal,
} from "../../lib/proveedores/seals.ts";

describe("normalizeSealCode", () => {
  it("pasa a mayúsculas, saca espacios y repone los guiones del folleto", () => {
    assert.equal(normalizeSealCode(" adx 7kq4 m9p2 "), "ADX-7KQ4-M9P2");
    assert.equal(normalizeSealCode("ADX7KQ4M9P2"), "ADX-7KQ4-M9P2");
    assert.equal(normalizeSealCode("adx-7kq4-m9p2"), "ADX-7KQ4-M9P2");
  });

  it("deja tal cual (en mayúsculas) lo que no tiene la forma impresa", () => {
    assert.equal(normalizeSealCode("abc-12"), "ABC-12");
    assert.equal(normalizeSealCode(null), "");
  });
});

describe("sendableSealCode", () => {
  it("no manda vacíos, largos ni caracteres que ningún código tiene", () => {
    assert.equal(sendableSealCode("   "), null);
    assert.equal(sendableSealCode("A".repeat(33)), null);
    assert.equal(sendableSealCode("ADX-7KQ4-M9P2<script>"), null);
    assert.equal(sendableSealCode("adx7kq4m9p2"), "ADX-7KQ4-M9P2");
  });
});

describe("sendableUtm", () => {
  it("acepta los valores del QR y descarta lo raro o largo", () => {
    assert.equal(sendableUtm("autodiagnostico-flyer"), "autodiagnostico-flyer");
    assert.equal(sendableUtm("flyer"), "flyer");
    assert.equal(sendableUtm("a b"), null);
    assert.equal(sendableUtm("x".repeat(101)), null);
    assert.equal(sendableUtm(undefined), null);
  });
});

describe("parseSeals", () => {
  it("tolera respuestas sin `seals` o con basura", () => {
    assert.deepEqual(parseSeals(undefined), []);
    assert.deepEqual(parseSeals("x"), []);
    assert.deepEqual(parseSeals([null, { slug: "a" }, { slug: "", name: "B" }]), []);
  });

  it("devuelve los sellos sin duplicados", () => {
    const seal = { slug: "equipped-by-autodiagnostico", name: "Equipado por Autodiagnóstico" };
    assert.deepEqual(parseSeals([seal, seal]), [seal]);
  });
});

describe("parseSealRedemptionResponse", () => {
  const body = { partnerId: "p", seal: { slug: "s", name: "S" }, alreadyHadSeal: false };

  it("200 es éxito, también con alreadyHadSeal", () => {
    assert.deepEqual(parseSealRedemptionResponse(200, body), {
      kind: "success",
      seal: { slug: "s", name: "S" },
      alreadyHadSeal: false,
    });
    assert.deepEqual(parseSealRedemptionResponse(200, { ...body, alreadyHadSeal: true }), {
      kind: "success",
      seal: { slug: "s", name: "S" },
      alreadyHadSeal: true,
    });
  });

  it("mapea los errores sin distinguir inválido de usado", () => {
    assert.equal(parseSealRedemptionResponse(404, null).kind, "invalid");
    assert.equal(parseSealRedemptionResponse(403, null).kind, "forbidden");
    assert.equal(parseSealRedemptionResponse(401, null).kind, "unauthenticated");
    assert.equal(parseSealRedemptionResponse(500, null).kind, "unknown");
    assert.equal(parseSealRedemptionResponse(200, { seal: null }).kind, "unknown");
  });
});

describe("withSeal", () => {
  it("no repite un sello que ya estaba", () => {
    const seal = { slug: "s", name: "S" };
    assert.deepEqual(withSeal([seal], seal), [seal]);
    assert.deepEqual(withSeal([], seal), [seal]);
  });
});
