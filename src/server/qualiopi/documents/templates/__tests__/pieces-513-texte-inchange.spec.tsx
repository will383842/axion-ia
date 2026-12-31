// @vitest-environment node

/**
 * REFONTE-513 — le dessin change, les MOTS non. Chaque pièce est rendue avec son gabarit d'avant et
 * avec le gabarit courant ; les deux suites de mots sont comparées. Seuls écarts admis : le bloc
 * d'en-tête retiré (« Organisme de formation », raison sociale, adresse, numéros : ils restent au
 * pied) et le slogan ajouté en tête.
 */

import React from "react";
import { describe, expect, it } from "vitest";

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";

import { IDENTITE_513 } from "./cas-513.spec-util";
import { CAS_513 } from "./pieces-513-cas.spec-util";

function mots(composant: unknown, data: unknown, estCopie: boolean): Map<string, number> {
  const texte = collectPdfText(
    React.createElement(
      composant as React.ComponentType<object>,
      { data: { ...(data as object), estCopie }, identite: IDENTITE_513 } as object,
    ),
  );
  const sac = new Map<string, number>();
  for (const m of texte
    .replace(/’/g, "'")
    // L'empreinte est coupée en lignes dans son cadre : on la recolle.
    .replace(/(?<=[0-9a-f]{16})\s+(?=[0-9a-f]{16})/g, "")
    .split(/\s+/)
    .map((x) => x.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%€]+$/gu, "").toLowerCase())
    .filter(Boolean)) {
    sac.set(m, (sac.get(m) ?? 0) + 1);
  }
  return sac;
}

function ecart(a: Map<string, number>, b: Map<string, number>): Record<string, number> {
  const d: Record<string, number> = {};
  for (const m of new Set([...a.keys(), ...b.keys()])) {
    const n = (b.get(m) ?? 0) - (a.get(m) ?? 0);
    if (n !== 0) d[m] = n;
  }
  return d;
}

/** Ce qui peut disparaître : les mots du bloc d'en-tête d'avant (tous encore au pied). */
const ENTETE = new Set(
  [
    "organisme de formation n",
    "axion-ia sas",
    IDENTITE_513.adresseSiege,
    `siret ${IDENTITE_513.siret}`,
    `nda ${IDENTITE_513.nda}`,
  ]
    .join(" ")
    .toLowerCase()
    .split(/[\s,]+/),
);
/** Ce qui peut apparaître : le slogan court, une fois. */
const SLOGAN = new Set(
  SLOGAN_AXION_COURT.replace(/’/g, "'")
    .toLowerCase()
    .split(/[\s.]+/),
);

describe("🔴 REFONTE-513 — mêmes mots avant et après", () => {
  for (const cas of CAS_513) {
    for (const estCopie of [false, true]) {
      it(`${cas.nom}${estCopie ? " (copie)" : ""}`, () => {
        const d = ecart(mots(cas.Avant, cas.data, estCopie), mots(cas.Nouveau, cas.data, estCopie));
        const perdus = Object.entries(d).filter(([m, n]) => n < 0 && !ENTETE.has(m));
        const ajoutes = Object.entries(d).filter(([m, n]) => n > 0 && !(n === 1 && SLOGAN.has(m)));
        expect(perdus).toEqual([]);
        expect(ajoutes).toEqual([]);
      });
    }
  }
});
