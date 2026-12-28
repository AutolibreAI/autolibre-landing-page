"use client";

import { useState } from "react";
import {
  DownloadButton,
  ResultPanel,
  ResultText,
  WhatsappButton,
} from "@/components/adaptador-obd2/result-panel";
import { PillSelect } from "@/components/ui/pill-select";
import {
  brandsOf,
  lookupCompatibility,
  modelsOf,
  type CompatibilityEntry,
  type ConnectedCar,
  yearsOf,
} from "@/lib/compatibility/lookup";
import { compatibilityCheckerContent as copy } from "@/lib/content/adaptador-obd2";
import { whatsappUrl } from "@/lib/whatsapp";

type CompatibilityCheckerProps = {
  /** Solo versiones en las que el adaptador trajo datos: son las únicas opciones. */
  readonly entries: readonly CompatibilityEntry[];
  /** Migas, `h1` y bajada: contenido server, arriba de los campos. */
  readonly children: React.ReactNode;
};

/**
 * Split de la primera pantalla: la búsqueda a la izquierda y la respuesta a
 * la derecha (en celular, abajo). Es client por los tres desplegables
 * encadenados; los datos llegan como props y no hay fetch. La lista completa
 * está más abajo en el HTML del server, así que sin JS la respuesta existe.
 */
export function CompatibilityChecker({
  entries,
  children,
}: CompatibilityCheckerProps) {
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");

  const car = brand && model && year ? `${brand} ${model} ${year}` : null;
  const result = car ? lookupCompatibility(entries, { brand, model, year: Number(year) }) : null;

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
      <div className="flex min-w-0 flex-col lg:py-6">
        {children}
        <div role="group" aria-label={copy.formLabel} className="mt-8 grid gap-4 sm:grid-cols-2">
          <PillSelect
            id="compatibilidad-marca"
            label={copy.brand.label}
            className="sm:col-span-2"
            value={brand}
            onChange={(event) => {
              setBrand(event.target.value);
              setModel("");
              setYear("");
            }}
          >
            <option value="">{copy.brand.placeholder}</option>
            {brandsOf(entries).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </PillSelect>
          <PillSelect
            id="compatibilidad-modelo"
            label={copy.model.label}
            value={model}
            disabled={!brand}
            onChange={(event) => {
              setModel(event.target.value);
              setYear("");
            }}
          >
            <option value="">{copy.model.placeholder}</option>
            {modelsOf(entries, brand).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </PillSelect>
          <PillSelect
            id="compatibilidad-anio"
            label={copy.year.label}
            value={year}
            disabled={!model}
            onChange={(event) => setYear(event.target.value)}
          >
            <option value="">{copy.year.placeholder}</option>
            {yearsOf(entries, brand, model).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </PillSelect>
        </div>
      </div>

      <ResultPanel>
        <div role="status">
          <Result result={result} car={car} connectedCount={entries.length} />
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          {result ? <DownloadButton /> : null}
          <WhatsappButton href={whatsappUrl(copy.whatsappText(car))} />
        </div>
      </ResultPanel>
    </div>
  );
}

function Result({
  result,
  car,
  connectedCount,
}: {
  readonly result: ConnectedCar | null;
  readonly car: string | null;
  readonly connectedCount: number;
}) {
  if (!result || !car) {
    return (
      <ResultText icon="car" title={copy.idle.title}>
        <p>{copy.idle.body(connectedCount)}</p>
        <p>{copy.idle.missing}</p>
      </ResultText>
    );
  }
  return (
    <ResultText icon="check" title={copy.connected.title(car)}>
      <p>{copy.connected.body(result.vehicles)}</p>
      {result.trims.length > 0 ? <p>{copy.connected.trims(result.trims)}</p> : null}
    </ResultText>
  );
}
