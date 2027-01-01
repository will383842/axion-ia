// @vitest-environment node

/**
 * REFONTE-511 — règlement intérieur, positionnement (vierge et rempli), organisation de l'action,
 * feuille d'émargement et évaluation réalisée au dessin charte v3 : aucun mot de l'ancien rendu ne
 * se perd (`mots-avant-511.json`, relevé sur les gabarits d'avant), et la mise en page du PDF réel
 * tient (rien hors page, rien sur le pied, aucun chevauchement, aucun bloc trop haut).
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { Case } from "../../charte/v3/session";
import { collectPdfText } from "../../collect-pdf-text";
import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { EmargementPdf } from "../emargement";
import { EvaluationRealiseePdf } from "../evaluation-realisee";
import { OrganisationActionPdf } from "../organisation-action";
import { PositionnementPdf } from "../positionnement";
import { PositionnementRempliPdf } from "../positionnement-rempli";
import { ReglementInterieurPdf } from "../reglement-interieur";
import { mots } from "./formation-cas-493.spec-util";
import { chevauchements, horsPage, rendre, surLePied } from "./geometrie-507.spec-util";
import { CAS_511, element511, type Cas511, type Piece511 } from "./session-cas-511.spec-util";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const GABARITS: Record<Piece511, unknown> = {
  reglement: ReglementInterieurPdf,
  positionnement: PositionnementPdf,
  "positionnement-rempli": PositionnementRempliPdf,
  organisation: OrganisationActionPdf,
  emargement: EmargementPdf,
  evaluation: EvaluationRealiseePdf,
};

const AVANT = JSON.parse(readFileSync(join(__dirname, "mots-avant-511.json"), "utf8")) as Record<
  string,
  string
>;

/** Mots que le dessin ajoute : slogan et pied. */
const AJOUTS_ADMIS = new Set(mots(`${SLOGAN_AXION_COURT} Axion IA com page n`));

/**
 * Retraits écrits : l'en-tête « Organisme de formation » (remplacé par le slogan) ; au
 * positionnement, « ≥ » devient « et plus » (la police n'a pas le signe) ; au règlement
 * intérieur, « email » s'écrit « e-mail » (REFONTE-521).
 */
const RETRAITS_ADMIS = new Set(["organisme"]);

const texteAvant = (cas: Cas511) => AVANT[`${cas.piece}/${cas.nom}`]!.split(" ");

/** Libellés des cases à cocher réellement dessinées. */
function cases(noeud: ReactNode): string[] {
  if (Array.isArray(noeud)) return noeud.flatMap(cases);
  if (!isValidElement<{ libelle?: string; children?: ReactNode }>(noeud)) return [];
  if (noeud.type === Case) return [noeud.props.libelle ?? ""];
  if (typeof noeud.type === "function") {
    return cases((noeud.type as (p: unknown) => ReactNode)(noeud.props));
  }
  return cases(noeud.props.children);
}

describe("REFONTE-511 : mêmes mots qu'avant", () => {
  for (const cas of CAS_511) {
    it(`${cas.piece} ${cas.nom}`, () => {
      const avant = texteAvant(cas);
      const apres = new Set(mots(collectPdfText(element511(GABARITS[cas.piece], cas))));
      expect(avant.length).toBeGreaterThan(30);
      const ajouts = new Set(AJOUTS_ADMIS);
      if (cas.piece === "positionnement") for (const m of ["et", "plus"]) ajouts.add(m);
      const retraits = new Set(RETRAITS_ADMIS);
      if (cas.piece === "reglement") {
        retraits.add("email");
        ajouts.add("mail");
      }
      expect(avant.filter((m) => !apres.has(m) && !retraits.has(m))).toEqual([]);
      const connus = new Set(avant);
      expect([...apres].filter((m) => !connus.has(m) && !ajouts.has(m))).toEqual([]);
    });
  }

  it("positionnement vierge : chaque réponse proposée garde sa case à cocher", () => {
    const cas = CAS_511.find((c) => c.piece === "positionnement" && c.nom === "vierge")!;
    const libelles = cases(element511(PositionnementPdf, cas)).map((l) =>
      l.replace(/\u00A0/g, " "),
    );
    // 4 niveaux, Non/Oui, 5 objectifs, 5 tailles.
    expect(libelles).toHaveLength(16);
    expect(libelles).toEqual(expect.arrayContaining(["Non", "Oui — préciser :", "Autre :"]));
  });

  it("aucun signe absent des polices", () => {
    for (const cas of CAS_511) {
      const texte = collectPdfText(element511(GABARITS[cas.piece], cas));
      expect(texte, `${cas.piece} ${cas.nom}`).not.toMatch(/[≥≤→\u202F]/);
    }
  });

  it("espace insécable devant « : » et « ; »", () => {
    for (const cas of CAS_511.filter((c) => !c.nom.startsWith("formation "))) {
      const texte = collectPdfText(element511(GABARITS[cas.piece], cas));
      expect(texte.match(/.{0,60} [:;].{0,20}/g) ?? [], `${cas.piece} ${cas.nom}`).toEqual([]);
    }
  });
});

/** Pages au plus, pour les cas ordinaires. */
const PAGES_MAX: Readonly<Record<string, number>> = {
  "reglement/normal": 5,
  "positionnement/vierge": 2,
  "positionnement-rempli/normal": 1,
  "positionnement-rempli/saisie organisme": 1,
  "organisation/une journée": 1,
  "organisation/calendrier absent": 1,
  "emargement/1 stagiaire 1 jour": 1,
  "emargement/15 stagiaires 1 jour": 2,
  "evaluation/normal": 1,
};

// `SORTIE_PDF=<dossier>` : garde les PDF rendus, pour les regarder.
describe("REFONTE-511 : mise en page du PDF réel", () => {
  for (const cas of CAS_511) {
    it(`${cas.piece} ${cas.nom}`, async () => {
      const rendu = await rendre(GABARITS[cas.piece], { data: cas.data, identite: cas.identite });
      const sortie = process.env["SORTIE_PDF"];
      if (sortie) {
        mkdirSync(sortie, { recursive: true });
        writeFileSync(join(sortie, `${cas.piece}--${cas.nom}.pdf`), rendu.buffer);
      }
      expect(rendu.alertes).toEqual([]);
      const id = cas.identite;
      const pied = [
        `${id.raisonSociale} — ${id.adresseSiege}`,
        [
          `SIRET ${id.siret}`,
          id.nda
            ? `NDA ${id.nda}`
            : "Déclaration d'activité non encore enregistrée (art. L.6351-1 C. trav.)",
        ].join("  ·  "),
        `${id.email}  ·  ${id.telephone}  ·  ${id.site}`,
        `Axion-IA.com  ·  ${id.raisonSociale}  ·  Page`,
      ].join(" ");
      rendu.pages.forEach((page, i) => {
        expect(chevauchements(page), `page ${i + 1}`).toEqual([]);
        expect(horsPage(page), `page ${i + 1}`).toEqual([]);
        expect(surLePied(page, pied), `page ${i + 1}`).toEqual([]);
        // Aucune page réduite au pied et à l'en-tête.
        expect(page.length, `page ${i + 1}`).toBeGreaterThan(14);
      });
      const max = PAGES_MAX[`${cas.piece}/${cas.nom}`];
      if (max !== undefined) expect(rendu.pages.length).toBeLessThanOrEqual(max);
    }, 180_000);
  }
});
