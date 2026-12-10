import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  autodiagnosticoUrl,
  findSealByCode,
  normalizeSealCode,
  parseSealRedemptionResponse,
  parseSeals,
  sendableSealCode,
  sendableUtm,
  withSeal,
} from "../../lib/proveedores/seals.ts";

describe("normalizeSealCode", () => {
  it("con un prefijo conocido: mayúsculas, sin espacios y con los guiones del folleto", () => {
    assert.equal(normalizeSealCode(" adx 7kq4 m9p2 ", ["ADX"]), "ADX-7KQ4-M9P2");
    assert.equal(normalizeSealCode("ADX7KQ4M9P2", ["ADX"]), "ADX-7KQ4-M9P2");
    assert.equal(normalizeSealCode("adx-7kq4-m9p2", ["ADX"]), "ADX-7KQ4-M9P2");
  });

  it("deja tal cual (en mayúsculas) lo que no es de un prefijo conocido o no tiene la forma impresa", () => {
    assert.equal(normalizeSealCode("abc12345678", ["ADX"]), "ABC12345678");
    assert.equal(normalizeSealCode("adx7kq4m9p2"), "ADX7KQ4M9P2");
    assert.equal(normalizeSealCode("adx-12", ["ADX"]), "ADX-12");
    assert.equal(normalizeSealCode(null), "");
  });
});

describe("findSealByCode", () => {
  const registry = {
    "equipped-by-autodiagnostico": { label: "Equipado por Autodiagnóstico", codePrefix: "ADX" },
    "sin-codigos": { label: "Otro sello" },
  };

  it("reconoce el prefijo con o sin guiones", () => {
    assert.equal(findSealByCode("ADX-7KQ4-M9P2", registry)?.slug, "equipped-by-autodiagnostico");
    assert.equal(findSealByCode("ADX7KQ4M9P2", registry)?.slug, "equipped-by-autodiagnostico");
  });

  it("normaliza minúsculas y espacios antes de comparar", () => {
    const found = findSealByCode(" adx-7kq4 m9p2", registry);
    assert.equal(found?.slug, "equipped-by-autodiagnostico");
    assert.equal(found?.entry.label, "Equipado por Autodiagnóstico");
  });

  it("devuelve null con un prefijo desconocido o sin código", () => {
    assert.equal(findSealByCode("ABC-1234-5678", registry), null);
    assert.equal(findSealByCode("ADXX-1234", registry), null);
    assert.equal(findSealByCode("ADX", registry), null);
    assert.equal(findSealByCode("", registry), null);
    assert.equal(findSealByCode(null, registry), null);
  });
});

describe("sendableSealCode", () => {
  it("no manda vacíos, largos ni caracteres que ningún código tiene", () => {
    assert.equal(sendableSealCode("   "), null);
    assert.equal(sendableSealCode("A".repeat(33)), null);
    assert.equal(sendableSealCode("ADX-7KQ4-M9P2<script>"), null);
  });

  it("acepta cualquier código de letras, números y guiones, sin exigir la forma de un socio", () => {
    assert.equal(sendableSealCode("adx 7kq4m9p2"), "ADX7KQ4M9P2");
    assert.equal(sendableSealCode("abc-12"), "ABC-12");
    assert.equal(sendableSealCode("A".repeat(32)), "A".repeat(32));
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

describe("autodiagnosticoUrl", () => {
  it("manda a la tienda con las UTMs de cada ubicación del banner", () => {
    assert.equal(
      autodiagnosticoUrl("cuenta"),
      "https://autodiagnostico.com.ar/?utm_source=autolibre&utm_medium=banner&utm_content=cuenta",
    );
    assert.equal(
      autodiagnosticoUrl("registro-exito"),
      "https://autodiagnostico.com.ar/?utm_source=autolibre&utm_medium=banner&utm_content=registro-exito",
    );
    assert.equal(
      new URL(autodiagnosticoUrl("registro")).searchParams.get("utm_content"),
      "registro",
    );
  });
});
