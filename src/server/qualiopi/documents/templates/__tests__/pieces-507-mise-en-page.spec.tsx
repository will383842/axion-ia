// @vitest-environment node

/**
 * REFONTE-507 — défauts de mise en page des pièces au dessin accepté, mesurés sur le PDF RÉEL.
 */

import { describe, expect, it } from "vitest";

import type { PreuveSignature } from "@/server/qualiopi/documents/base-layout";

import { ContratCadrePdf } from "../contrat-cadre";
import { ConventionPdf } from "../convention";
import { ConventionTripartitePdf } from "../convention-tripartite";
import { LettreMissionV2Pdf } from "../lettre-mission-v2";
import {
  CONTRAT_486,
  CONTRAT_ORGANISME_486,
  CONVENTION_486,
  IDENTITE_486,
  TRIPARTITE_486,
  lettre486,
} from "./cas-486.spec-util";
import { lignes, mm, rendre, type Texte } from "./geometrie-507.spec-util";

const EMPREINTE = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";

const preuve = (nom: string): PreuveSignature => ({
  signataireNom: nom,
  signataireQualite: "Présidente",
  signeAtLisible: "5 mai 2026 à 10:15 (heure de Paris)",
  empreinte: EMPREINTE,
  methode: "trace",
  imageSrc:
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
});

/**
 * Chaque texte d'un cadre de signature reste dans ce cadre. Les cadres se repèrent à leur titre :
 * les titres sont alignés, à l'écart (3 mm) et au retrait (3 mm) de `charte/v3` près.
 */
function debordements(pages: Texte[][], titres: string[]): string[] {
  const page = pages.find((p) => p.some((t) => t.str.startsWith("Empreinte")));
  if (!page) return ["aucune empreinte imprimée"];
  const tetes = titres.map((n) => page.findLast((t) => t.str.startsWith(n))!);
  if (tetes.includes(undefined as never)) return [`titre de cadre introuvable : ${titres.join()}`];
  const pas = tetes[1]!.x - tetes[0]!.x;
  const fautes: string[] = [];
  const haut = tetes[0]!.y - 1;
  const bas = Math.max(...page.filter((t) => t.str.startsWith("Empreinte")).map((t) => t.y), haut);
  for (const t of page) {
    if (t.y < haut || t.y > bas + 25 || t.str.startsWith("La contresignature")) continue;
    if (t.corps > 9.6) continue;
    const i = tetes.findLastIndex((h) => t.x >= h.x - 1);
    if (i < 0) continue;
    const droite = tetes[i]!.x + pas - mm(9);
    if (t.x + t.l > droite + 0.5) fautes.push(`cadre ${i + 1} : ${t.str}`);
  }
  return fautes;
}

const SIGNEES = [
  {
    nom: "convention",
    composant: ConventionPdf,
    data: {
      ...CONVENTION_486,
      signatures: { axionia: preuve("Camille Martin"), client: preuve("Claire Fontaine") },
    },
    titres: ["Pour l'organisme de formation", "Pour le client"],
  },
  {
    nom: "convention tripartite",
    composant: ConventionTripartitePdf,
    data: {
      ...TRIPARTITE_486,
      signatures: {
        axionia: preuve("Camille Martin"),
        client: preuve("Claire Fontaine"),
        financeur: preuve("Paul Exemple"),
      },
    },
    titres: ["Pour l'organisme", "Pour le client", "Pour l'OPCO"],
  },
  ...[CONTRAT_486, CONTRAT_ORGANISME_486].map((c) => ({
    nom: `contrat-cadre ${c.nature}`,
    composant: ContratCadrePdf,
    data: {
      ...c,
      dessin: 3 as const,
      signatures: { axionia: preuve("Camille Martin"), sous_traitant: preuve("Claire Fontaine") },
    },
    titres: [
      c.nature === "organisme" ? "Pour l'organisme sous-traitant" : "Le formateur indépendant",
      "Pour Axion-IA SAS",
    ],
  })),
  {
    nom: "lettre de mission",
    composant: LettreMissionV2Pdf,
    data: {
      ...lettre486(),
      dessin: 3 as const,
      signatures: { axionia: preuve("Camille Martin"), formateur: preuve("Claire Fontaine") },
    },
    titres: ["Pour le formateur", "Pour Axion-IA SAS"],
  },
];

describe("REFONTE-507, point 1 — pièces signées : l'empreinte reste dans son cadre", () => {
  for (const p of SIGNEES) {
    it(`${p.nom} : chaque mot dans son cadre, l'empreinte entière`, async () => {
      const r = await rendre(p.composant, { data: p.data, identite: IDENTITE_486 });
      expect(debordements(r.pages, p.titres)).toEqual([]);
      const colle = r.pages.map((pg) => pg.map((t) => t.str).join("")).join("");
      // Coupée en lignes fixes, SANS tiret ajouté.
      expect(colle).not.toMatch(/[0-9a-f]{4}-(?![0-9])/);
      const hexa = r.pages
        .flatMap((pg) => lignes(pg))
        .flatMap((t) => t.str.match(/[0-9a-f]{16,}/g) ?? [])
        .join("");
      expect(hexa.length).toBe(EMPREINTE.length * p.titres.length);
    }, 120_000);
  }
});
