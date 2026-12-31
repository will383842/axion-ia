// @vitest-environment node

/**
 * Convocation, programme, livret, questionnaire et grille au dessin charte v3 (REFONTE-493) :
 * aucun mot de l'ancien rendu ne se perd (`mots-avant-493.json`, relevé sur les gabarits d'avant),
 * et le nombre de pages reste tenu.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { collectPdfText } from "../../collect-pdf-text";
import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { ConvocationPdf } from "../convocation";
import { GrilleEvaluationPdf } from "../grille-evaluation";
import { LivretAccueilPdf } from "../livret-accueil";
import { ProgrammeFormationPdf } from "../programme-formation";
import { SatisfactionPdf } from "../satisfaction";
import { SatisfactionRempliePdf } from "../satisfaction-remplie";
import { CAS_493, element493, mots, type Piece493 } from "./formation-cas-493.spec-util";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const GABARITS: Record<Piece493, unknown> = {
  convocation: ConvocationPdf,
  programme: ProgrammeFormationPdf,
  livret: LivretAccueilPdf,
  satisfaction: SatisfactionPdf,
  "satisfaction-remplie": SatisfactionRempliePdf,
  grille: GrilleEvaluationPdf,
};

const AVANT = JSON.parse(readFileSync(join(__dirname, "mots-avant-493.json"), "utf8")) as Record<
  string,
  string
>;

/** Mots que le dessin ajoute : slogan, pied, cachet de durée, apostrophes recollées. */
const AJOUTS_ADMIS = new Set(mots(`${SLOGAN_AXION_COURT} Axion IA com page heure heures n`));

/** Seul mot retiré : l'en-tête « Organisme de formation », remplacé par le slogan (comme au devis v7). */
const RETRAITS_ADMIS = new Set(["organisme"]);

/**
 * Livret, section 1 (REFONTE-503), seule différence de texte : « Nous dispensons des formations
 * professionnelles dans… » devient « Nous formons vos équipes dans… ».
 */
// REFONTE-511 : « Email » et « email » deviennent « E-mail » et « e-mail ».
const LIVRET_503 = {
  retraits: ["dispensons", "professionnelles", "email"],
  ajouts: ["formons", "équipes", "e", "mail"],
};

describe("REFONTE-493 : mêmes mots qu'avant", () => {
  for (const cas of CAS_493) {
    it(`${cas.piece} ${cas.nom}`, () => {
      const avant = AVANT[`${cas.piece}/${cas.nom}`]!.split(" ");
      const apres = new Set(mots(collectPdfText(element493(GABARITS[cas.piece], cas))));
      expect(avant.length).toBeGreaterThan(30);
      const propre = cas.piece === "livret" ? LIVRET_503 : { retraits: [], ajouts: [] };
      const retraits = new Set<string>([...RETRAITS_ADMIS, ...propre.retraits]);
      const ajouts = new Set<string>([...AJOUTS_ADMIS, ...propre.ajouts]);
      expect(avant.filter((m) => !apres.has(m) && !retraits.has(m))).toEqual([]);
      const connus = new Set(avant);
      expect([...apres].filter((m) => !connus.has(m) && !ajouts.has(m))).toEqual([]);
    });
  }
});

/** Nombre de pages attendu au plus, par pièce (cas ordinaires ; les cas longs : une de plus). */
const PAGES_MAX: Record<Piece493, number> = {
  convocation: 2,
  programme: 2,
  livret: 5,
  satisfaction: 2,
  "satisfaction-remplie": 1,
  grille: 2,
};

// `SORTIE_PDF=<dossier>` : garde les PDF rendus, pour les regarder.
describe("REFONTE-493 : rendu", () => {
  for (const cas of CAS_493) {
    it(`${cas.piece} ${cas.nom}`, async () => {
      const pdf = await renderToBuffer(element493(GABARITS[cas.piece], cas) as never);
      const sortie = process.env["SORTIE_PDF"];
      if (sortie) {
        mkdirSync(sortie, { recursive: true });
        writeFileSync(join(sortie, `${cas.piece}-${cas.nom}.pdf`), pdf);
      }
      const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
      expect(pages).toBeGreaterThanOrEqual(1);
      // Distanciel : trois pages, comme avec le gabarit d’avant.
      const enPlus =
        cas.piece === "convocation" ? cas.nom === "distanciel" : cas.nom.includes("long");
      expect(pages).toBeLessThanOrEqual(PAGES_MAX[cas.piece] + (enPlus ? 1 : 0));
    }, 60_000);
  }
});
