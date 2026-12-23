/**
 * Guide de conviction v2 (fiche 3) : les quatre rédacteurs annexes des pages de ville portent la
 * forme courte de la consigne, et leurs prompts ne contredisent plus le guide.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sansRegleRemboursement } from "@/content/__tests__/helpers-regle-remboursement";
import {
  avecConsigneConviction,
  avecConsigneConvictionCourte,
  CONSIGNE_CONVICTION,
  CONSIGNE_CONVICTION_COURTE,
  MARQUEUR_GUIDE_CONVICTION,
} from "../../brand/guide-conviction";
import { formulesRefuseesTrouvees } from "../../brand/formules-refusees";

const ALLUME = { CONTENU_GUIDE_CONVICTION_V1: "true" };
const occurrences = (t: string, m: string) => t.split(m).length - 1;

const FICHIERS = [
  "landing-ville-cas-usage.ts",
  "landing-ville-ecosystem.ts",
  "landing-ville-faq-extended.ts",
  "landing-ville-secteurs.ts",
  "ville-hub-copy.ts",
];
const lire = (f: string) => readFileSync(join(__dirname, "..", f), "utf-8");

describe("forme courte de la consigne de conviction", () => {
  it("tient en une douzaine de lignes au plus", () => {
    expect(CONSIGNE_CONVICTION_COURTE.split("\n").length).toBeLessThanOrEqual(12);
    expect(CONSIGNE_CONVICTION_COURTE.length).toBeLessThan(CONSIGNE_CONVICTION.length / 2);
  });

  it("porte public, cinq gains, premier contact, prix et interdits", () => {
    const c = CONSIGNE_CONVICTION_COURTE;
    for (const x of [
      "TPE",
      "PME",
      "marges",
      "charges de personnel",
      "chiffre d'affaires",
      "productivité",
      "rentabilité",
      "PREMIER CONTACT",
      "Journée IA",
      "sur devis",
      "Diagnostic IA",
      "abonnement",
    ]) {
      expect(c).toContain(x);
    }
  });

  it("n'écrit aucun seuil de taille, aucun montant en chiffres, et ne parle ni d'ETI ni de grands groupes", () => {
    // La garantie est recopiée mot pour mot (jeton de prix à part) : seule elle porte un montant.
    const c = sansRegleRemboursement(CONSIGNE_CONVICTION_COURTE);
    expect(c).not.toMatch(/\bETI\b|grands? groupes?|grande entreprise/i);
    expect(c).not.toMatch(/\d[\d\s  ]*(?:€|euros?|M€|millions?)/i);
    expect(c).not.toMatch(/1 ?490|1 ?690/);
    expect(formulesRefuseesTrouvees(c.replace(/« [^»]*»/g, ""))).toEqual([]);
  });

  it("éteint : prompt inchangé ; allumé : une seule fois, idempotent, quelle que soit la forme déjà posée", () => {
    expect(avecConsigneConvictionCourte("base", {})).toBe("base");
    const une = avecConsigneConvictionCourte("base", ALLUME);
    expect(occurrences(une, MARQUEUR_GUIDE_CONVICTION)).toBe(1);
    expect(avecConsigneConvictionCourte(une, ALLUME)).toBe(une);
    const complete = avecConsigneConviction("base", ALLUME);
    expect(avecConsigneConvictionCourte(complete, ALLUME)).toBe(complete);
    expect(avecConsigneConviction(une, ALLUME)).toBe(une);
  });
});

describe("rédacteurs de ville", () => {
  it.each(FICHIERS.slice(0, 4))("%s branche la forme courte sur son prompt système", (f) => {
    const s = lire(f);
    expect(s).toContain("avecConsigneConvictionCourte(`Tu es expert SEO");
  });

  it.each(FICHIERS)(
    "%s ne décrit plus d'ETI ni de grand groupe comme public, ni abonnement, ni Diagnostic IA",
    (f) => {
      const s = lire(f);
      expect(s).not.toMatch(/\*\*ETI\*\*|\*\*Grand groupe\*\*/);
      expect(s).not.toMatch(/Diagnostic IA|abonnement|par mois/i);
    },
  );
});
