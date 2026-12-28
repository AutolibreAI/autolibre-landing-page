import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  brandsOf,
  connectedByBrand,
  connectedOnly,
  displayName,
  lookupCompatibility,
  modelsOf,
  parseCompatibility,
  yearsOf,
} from "../../lib/compatibility/lookup.ts";

const row = (
  brand: string,
  model: string,
  year: number,
  trim: string,
  connectedVehicles: number,
  attemptedVehicles = Math.max(connectedVehicles, 1),
) => ({ brand, model, year, trim, attemptedVehicles, connectedVehicles });

const entries = parseCompatibility({
  vehicles: [
    row("TOYOTA", "COROLLA", 2013, "XEI 1.8 M/T", 1),
    row("TOYOTA", "COROLLA", 2013, "SEG 1.8 A/T", 2),
    row("Toyota", "Corolla", 2015, "XEI", 1),
    row("TOYOTA", "HILUX", 2010, "SR", 0, 2),
    row("BMW", "118I", 2012, "", 1),
  ],
})!;

describe("displayName", () => {
  it("baja las mayúsculas sin romper siglas ni nombres con números", () => {
    assert.equal(displayName("VOLKSWAGEN"), "Volkswagen");
    assert.equal(displayName("GRAND  VITARA"), "Grand Vitara");
    assert.equal(displayName("BMW"), "BMW");
    assert.equal(displayName("HR-V"), "HR-V");
    assert.equal(displayName("Citroën"), "Citroën");
  });
});

describe("parseCompatibility", () => {
  it("distingue una respuesta inválida de una lista vacía", () => {
    assert.equal(parseCompatibility(null), null);
    assert.equal(parseCompatibility({ error: "x" }), null);
    assert.deepEqual(parseCompatibility({ vehicles: [] }), []);
  });

  it("descarta solo las filas incompletas", () => {
    const parsed = parseCompatibility({
      vehicles: [row("FIAT", "UNO", 2005, "1.3", 1), { brand: "FIAT" }, null, row("", "X", 2005, "", 1)],
    });
    assert.equal(parsed?.length, 1);
  });

  it("une la misma marca escrita con distintas mayúsculas", () => {
    assert.deepEqual(brandsOf(entries), ["BMW", "Toyota"]);
    assert.deepEqual(modelsOf(entries, "Toyota"), ["Corolla", "Hilux"]);
  });
});

describe("lookupCompatibility", () => {
  it("suma los autos de todas las versiones del mismo año", () => {
    assert.deepEqual(lookupCompatibility(entries, { brand: "Toyota", model: "Corolla", year: 2013 }), {
      vehicles: 3,
      trims: ["SEG 1.8 A/T", "XEI 1.8 M/T"],
    });
  });

  it("no confirma otro año, un intento sin datos ni un auto sin probar", () => {
    for (const car of [
      { brand: "Toyota", model: "Corolla", year: 2014 },
      { brand: "Toyota", model: "Hilux", year: 2010 },
      { brand: "Fiat", model: "Uno", year: 2013 },
    ]) {
      assert.equal(lookupCompatibility(entries, car), null);
    }
  });
});

describe("opciones del buscador", () => {
  it("ofrece solo autos en los que ya funcionó, y todas dan resultado", () => {
    const options = connectedOnly(entries);
    assert.deepEqual(modelsOf(options, "Toyota"), ["Corolla"]);
    assert.deepEqual(yearsOf(options, "Toyota", "Corolla"), [2015, 2013]);
    for (const brand of brandsOf(options))
      for (const model of modelsOf(options, brand))
        for (const year of yearsOf(options, brand, model))
          assert.ok(lookupCompatibility(options, { brand, model, year }));
  });
});

describe("connectedByBrand", () => {
  it("deja afuera los que nunca trajeron datos", () => {
    const groups = connectedByBrand(entries);
    assert.deepEqual(groups.map((group) => group.brand), ["BMW", "Toyota"]);
    assert.ok(groups.every((group) => group.cars.every((car) => car.connectedVehicles > 0)));
  });
});
