import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ATTRIBUTION_LIMITS,
  ATTRIBUTION_TTL_MS,
  captureAttribution,
  decideOnEntry,
  externalReferrer,
  isAttributionExpired,
  parseStoredAttribution,
  sanitizeAttribution,
  type Attribution,
  type EntryVisit,
} from "../../lib/attribution.ts";

// Atribución de campaña del pedido (campaña "Antes de la ruta", 2026-12):
// last touch con utm_*/gclid/fbclid, 30 días, nunca se pisa con referrer solo.

const NOW = new Date("2026-12-01T12:00:00.000Z");
const HOST = "autolibre.ai";

function visit(search: string, overrides: Partial<EntryVisit> = {}): EntryVisit {
  return {
    search,
    landingUrl: `https://${HOST}/pedido${search}`,
    referrer: "",
    currentHost: HOST,
    now: NOW,
    ...overrides,
  };
}

const STORED: Attribution = {
  utm_source: "google",
  utm_medium: "cpc",
  utm_campaign: "antes-de-la-ruta",
  utm_content: null,
  utm_term: null,
  gclid: "Abc123",
  fbclid: null,
  referrer: "https://www.google.com/",
  landing_url: "https://autolibre.ai/?utm_source=google",
  captured_at: "2026-11-20T10:00:00.000Z",
};

describe("captureAttribution", () => {
  it("captura los 7 parámetros, el referrer externo y la landing", () => {
    const search =
      "?utm_source=Meta&utm_medium=Paid-Social&utm_campaign=Antes-De-La-Ruta&utm_content=Video-1&utm_term=Cambio%20De%20Aceite&gclid=GcL1d&fbclid=FbCl1D";
    const record = captureAttribution(visit(search, { referrer: "https://l.facebook.com/" }));
    assert.deepEqual(record, {
      utm_source: "meta",
      utm_medium: "paid-social",
      utm_campaign: "antes-de-la-ruta",
      utm_content: "video-1",
      // utm_term y los click IDs no se pasan a minúsculas.
      utm_term: "Cambio De Aceite",
      gclid: "GcL1d",
      fbclid: "FbCl1D",
      referrer: "https://l.facebook.com/",
      landing_url: `https://autolibre.ai/pedido${search}`,
      captured_at: NOW.toISOString(),
    });
  });

  it("un solo gclid alcanza; lo que falta va null", () => {
    const record = captureAttribution(visit("?gclid=xyz"));
    assert.equal(record?.gclid, "xyz");
    assert.equal(record?.utm_source, null);
    assert.equal(record?.referrer, null);
  });

  it("sin parámetros de campaña devuelve null aunque haya referrer externo", () => {
    assert.equal(
      captureAttribution(visit("?q=frenos", { referrer: "https://www.google.com/" })),
      null,
    );
    assert.equal(captureAttribution(visit("")), null);
  });

  it("parámetros vacíos o solo espacios no cuentan", () => {
    assert.equal(captureAttribution(visit("?utm_source=&utm_medium=%20%20")), null);
  });

  it("recorta y aplica los topes de largo", () => {
    const long = "a".repeat(600);
    const record = captureAttribution(
      visit(`?utm_source=%20${long}%20&utm_term=${long}&gclid=${long}&fbclid=${long}`, {
        landingUrl: `https://${HOST}/${"x".repeat(3000)}`,
      }),
    );
    assert.equal(record?.utm_source?.length, ATTRIBUTION_LIMITS.utm);
    assert.equal(record?.utm_term?.length, ATTRIBUTION_LIMITS.utmTerm);
    assert.equal(record?.gclid?.length, ATTRIBUTION_LIMITS.clickId);
    assert.equal(record?.fbclid?.length, ATTRIBUTION_LIMITS.clickId);
    assert.equal(record?.landing_url?.length, ATTRIBUTION_LIMITS.url);
  });
});

describe("externalReferrer", () => {
  it("descarta el mismo host, vacío y lo que no parsea", () => {
    assert.equal(externalReferrer("https://autolibre.ai/blog", HOST), null);
    assert.equal(externalReferrer("https://AUTOLIBRE.ai/", HOST), null);
    assert.equal(externalReferrer("", HOST), null);
    assert.equal(externalReferrer("no es una url", HOST), null);
  });

  it("acepta otro host (un subdominio también es externo)", () => {
    assert.equal(externalReferrer("https://www.google.com/", HOST), "https://www.google.com/");
    assert.equal(externalReferrer("https://app.autolibre.ai/", HOST), "https://app.autolibre.ai/");
  });
});

describe("decideOnEntry", () => {
  it("con campaña pisa todo (last touch)", () => {
    const captured = captureAttribution(visit("?utm_source=tiktok"));
    const decision = decideOnEntry(captured, JSON.stringify(STORED), NOW);
    assert.equal(decision.action, "write");
    if (decision.action !== "write") return;
    assert.equal(decision.record.utm_source, "tiktok");
    assert.equal(decision.record.gclid, null);
  });

  it("sin campaña deja intacto un registro vigente", () => {
    assert.deepEqual(decideOnEntry(null, JSON.stringify(STORED), NOW), { action: "keep" });
  });

  it("sin campaña y sin nada guardado no guarda nada", () => {
    assert.deepEqual(decideOnEntry(null, null, NOW), { action: "keep" });
  });

  it("borra lo vencido o roto", () => {
    const old = { ...STORED, captured_at: "2026-10-01T00:00:00.000Z" };
    assert.deepEqual(decideOnEntry(null, JSON.stringify(old), NOW), { action: "remove" });
    assert.deepEqual(decideOnEntry(null, "{no json", NOW), { action: "remove" });
  });
});

describe("parseStoredAttribution / isAttributionExpired", () => {
  it("devuelve el registro vigente", () => {
    assert.deepEqual(parseStoredAttribution(JSON.stringify(STORED), NOW), STORED);
  });

  it("vence pasados 30 días de captured_at", () => {
    const capturedAt = new Date(NOW.getTime() - ATTRIBUTION_TTL_MS).toISOString();
    const atLimit = { ...STORED, captured_at: capturedAt };
    const later = new Date(NOW.getTime() + 1);
    assert.equal(isAttributionExpired(atLimit, NOW), false);
    assert.equal(isAttributionExpired(atLimit, later), true);
    assert.equal(parseStoredAttribution(JSON.stringify(atLimit), later), null);
  });

  it("null, vacío o algo que no es un registro → null", () => {
    assert.equal(parseStoredAttribution(null, NOW), null);
    assert.equal(parseStoredAttribution("", NOW), null);
    assert.equal(parseStoredAttribution("[]", NOW), null);
  });
});

describe("sanitizeAttribution (route)", () => {
  it("allow-list de las 10 claves, en snake_case y con null en lo que falta", () => {
    const result = sanitizeAttribution({
      utm_source: " Google ",
      gclid: "Abc",
      captured_at: "2026-11-30T09:00:00-03:00",
      extra: "x",
    });
    assert.deepEqual(result, {
      utm_source: "google",
      utm_medium: null,
      utm_campaign: null,
      utm_content: null,
      utm_term: null,
      gclid: "Abc",
      fbclid: null,
      referrer: null,
      landing_url: null,
      captured_at: "2026-11-30T12:00:00.000Z",
    });
    assert.deepEqual(Object.keys(result ?? {}), [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_content",
      "utm_term",
      "gclid",
      "fbclid",
      "referrer",
      "landing_url",
      "captured_at",
    ]);
  });

  it("solo strings: números, objetos y arrays se descartan", () => {
    const result = sanitizeAttribution({
      utm_source: 123,
      utm_medium: { a: 1 },
      utm_campaign: ["x"],
      fbclid: "ok",
      captured_at: STORED.captured_at,
    });
    assert.equal(result?.utm_source, null);
    assert.equal(result?.utm_medium, null);
    assert.equal(result?.utm_campaign, null);
    assert.equal(result?.fbclid, "ok");
  });

  it("aplica los mismos topes", () => {
    const result = sanitizeAttribution({
      utm_campaign: "C".repeat(300),
      referrer: `https://x.com/${"r".repeat(3000)}`,
      captured_at: STORED.captured_at,
    });
    assert.equal(result?.utm_campaign, "c".repeat(ATTRIBUTION_LIMITS.utm));
    assert.equal(result?.referrer?.length, ATTRIBUTION_LIMITS.url);
  });

  it("captured_at tiene que parsear como fecha", () => {
    assert.equal(sanitizeAttribution({ ...STORED, captured_at: "ayer" }), null);
    assert.equal(sanitizeAttribution({ ...STORED, captured_at: 1733000000000 }), null);
    assert.equal(sanitizeAttribution({ ...STORED, captured_at: undefined }), null);
  });

  it("sin ningún parámetro de campaña no es válida", () => {
    assert.equal(
      sanitizeAttribution({
        referrer: "https://www.google.com/",
        landing_url: "https://autolibre.ai/",
        captured_at: STORED.captured_at,
      }),
      null,
    );
  });

  it("lo que no es un objeto → null", () => {
    for (const raw of [null, undefined, "x", 1, true, [STORED]]) {
      assert.equal(sanitizeAttribution(raw), null);
    }
  });
});
