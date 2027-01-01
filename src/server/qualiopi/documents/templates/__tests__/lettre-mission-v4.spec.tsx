// @vitest-environment node

/**
 * REFONTE-525 — lettre de mission v4 (dessin accepté) : mêmes MOTS que la v1, versions 2 et 3
 * toujours rejouables, rendu réel sur les cas limites.
 */

import React from "react";
import { describe, expect, it } from "vitest";

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { collectPdfText } from "@/server/qualiopi/documents/collect-pdf-text";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { composantGabarit } from "@/server/qualiopi/documents/signature/exemplaire-signe";

import { LettreMissionPdf as LettreV1 } from "../archives/lettre-mission.v1";
import { LettreMissionV2Pdf as LettreUnePageV2 } from "../archives/lettre-mission-v2.v2";
import { LettreMissionPdf, type LettreMissionData } from "../lettre-mission";
import { LettreMissionV2Pdf } from "../lettre-mission-v2";

import { CAS_525, CADRE_525, IDENTITE_525, LETTRE_525, SIGNEE_525 } from "./cas-525.spec-util";

function mots(composant: unknown, data: unknown): Map<string, number> {
  const texte = collectPdfText(
    React.createElement(
      composant as React.ComponentType<object>,
      {
        data,
        identite: IDENTITE_525,
      } as object,
    ),
  );
  const sac = new Map<string, number>();
  for (const m of texte
    .replace(/’/g, "'")
    .replace(/(?<=[0-9a-f]{16})\s+(?=[0-9a-f]{16})/g, "")
    .split(/\s+/)
    .map((x) => x.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%€]+$/gu, "").toLowerCase())
    .filter(Boolean)) {
    sac.set(m, (sac.get(m) ?? 0) + 1);
  }
  return sac;
}

/** Ce qui peut disparaître : le bloc d'en-tête d'avant (tout reste au pied ou au bandeau). */
const ENTETE = new Set(
  [
    "organisme de formation",
    IDENTITE_525.raisonSociale,
    IDENTITE_525.adresseSiege,
    `siret ${IDENTITE_525.siret}`,
    `nda ${IDENTITE_525.nda}`,
  ]
    .join(" ")
    .toLowerCase()
    .split(/[\s,]+/),
);
const SLOGAN = new Set(
  SLOGAN_AXION_COURT.replace(/’/g, "'")
    .toLowerCase()
    .split(/[\s.]+/),
);

const pages = (pdf: Buffer): number =>
  (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;

describe("🔴 REFONTE-525 — mêmes mots que la v1", () => {
  for (const [nom, data] of CAS_525) {
    it(nom, () => {
      const avant = mots(LettreV1, data);
      const apres = mots(LettreMissionPdf, data);
      const ecart = [...new Set([...avant.keys(), ...apres.keys()])].map(
        (m) => [m, (apres.get(m) ?? 0) - (avant.get(m) ?? 0)] as const,
      );
      expect(ecart.filter(([m, n]) => n < 0 && !ENTETE.has(m))).toEqual([]);
      expect(ecart.filter(([m, n]) => n > 0 && !(n === 1 && SLOGAN.has(m)))).toEqual([]);
    });
  }
});

/** Titres d'articles, dans l'ordre de l'arbre (la prop `title` des sections). */
function titresDArticles(composant: unknown, data: LettreMissionData): string[] {
  const titres: string[] = [];
  const parcourir = (noeud: React.ReactNode): void => {
    if (Array.isArray(noeud)) return noeud.forEach(parcourir);
    if (!React.isValidElement(noeud)) return;
    const props = noeud.props as { title?: unknown; children?: React.ReactNode };
    if (typeof props.title === "string") titres.push(props.title);
    parcourir(props.children);
  };
  const rendre = composant as (p: object) => React.ReactNode;
  parcourir(rendre({ data, identite: IDENTITE_525 }));
  return titres;
}

describe("🔴 REFONTE-528 — mêmes articles que la v1, dans le même ordre", () => {
  for (const [nom, data] of CAS_525) {
    it(nom, () => {
      const avant = titresDArticles(LettreV1, data);
      expect(avant.length).toBeGreaterThanOrEqual(11);
      expect(titresDArticles(LettreMissionPdf, data)).toEqual(avant);
    });
  }
});

describe("REFONTE-525 — registre des versions de la lettre de mission", () => {
  it("v1 archivée, v2 et v3 arrêtées, v4 courante : chacune garde son composant", () => {
    expect(composantGabarit("lettre_mission", 1)).toBe(LettreV1);
    expect(composantGabarit("lettre_mission", 2)).toBe(LettreUnePageV2);
    expect(composantGabarit("lettre_mission", 3)).toBe(LettreMissionV2Pdf);
    expect(composantGabarit("lettre_mission", 4)).toBe(LettreMissionPdf);
    expect(composantGabarit("lettre_mission", 5)).toBeNull();
  });
});

const LONG = "Atelier appliqué aux métiers du bâtiment et des services. ".repeat(52);

const LIMITES: ReadonlyArray<readonly [string, LettreMissionData]> = [
  ["objet de 3 000 caractères", { ...LETTRE_525, objetMission: LONG }],
  ["objet de 6 000 caractères", { ...LETTRE_525, objetMission: LONG + LONG }],
  [
    "noms et adresses longs, champs vides",
    {
      ...LETTRE_525,
      formateur: {
        nomPrenom: "Marie-Charlotte de La Rochefoucauld-Montmorency ".repeat(4).trim(),
        email: "prenom.tres.long.compose.de.la.rochefoucauld@societe-exemple-formation.example.fr",
        adresse: "Bâtiment B, zone artisanale des Grands Champs, ".repeat(8),
        specialite: "",
      },
      dateMission: "",
    },
  ],
  [
    "30 prestations, 30 rémunérations",
    {
      ...CADRE_525,
      formations: Array.from({ length: 5 }, () => CADRE_525.formations).flat(),
      remunerations: Array.from({ length: 30 }, (_, i) => ({
        intitule: `Prestation exemple ${i + 1} au libellé volontairement très long et détaillé`,
        libelle: "450,00 € HT par jour",
      })),
    },
  ],
  [
    "signée, noms longs, identité incomplète",
    {
      ...SIGNEE_525,
      estCopie: true,
      formateur: { ...LETTRE_525.formateur, nomPrenom: "Jean-Baptiste ".repeat(12).trim() },
    },
  ],
];

describe("REFONTE-525 — rendu réel de la v4 sur les cas limites", () => {
  for (const [nom, data] of [...CAS_525, ...LIMITES]) {
    it(`${nom} : se rend`, async () => {
      const { buffer } = await renderPdfToBuffer(
        React.createElement(LettreMissionPdf, { data, identite: IDENTITE_525 }),
      );
      expect(pages(buffer)).toBeGreaterThanOrEqual(4);
      expect(pages(buffer)).toBeLessThanOrEqual(12);
    }, 120_000);
  }
});
