import { describe, expect, it } from "vitest";
import {
  OFFRES_PARRAINAGE,
  OFFRE_SYSTEME_IO,
  type OffrePartenaire,
} from "@/content/partenaires/offres";
import {
  classeEvenementPartenaire,
  ligneLegale,
  modeParrainage,
  offresVisibles,
  parrainageActif,
  primeAffichable,
  totalPrimes,
} from "@/lib/partenaires/offres-visibles";

const AUJOURDHUI = new Date("2026-12-20T12:00:00Z");
const finom = OFFRES_PARRAINAGE[0];
const bourso = OFFRES_PARRAINAGE[1];
const boursoAvecLien: OffrePartenaire = bourso;

describe("offres de parrainage", () => {
  it("deux liens présents : duo, Finom puis BoursoBank, total de 430", () => {
    expect(modeParrainage()).toBe("duo");
    expect(offresVisibles().map((o) => o.id)).toEqual(["finom", "boursobank"]);
    expect(totalPrimes(offresVisibles(), AUJOURDHUI)).toBe(430);
  });

  it("lien BoursoBank : celui de Will, rel posé par le composant", () => {
    expect(bourso.lien).toBe(
      "https://www.boursobank.com/landing/parrainage?code_parrain=WIJU1201&origine=868",
    );
  });

  it("deux liens : duo, total de 430", () => {
    const deux = [finom, boursoAvecLien];
    expect(totalPrimes(deux, AUJOURDHUI)).toBe(430);
    const l = ligneLegale(deux);
    expect(l.debut).toBe("Liens de parrainage · offres de Finom Payments B.V. et de BoursoBank, ");
    expect(l.liens.map((x) => x.texte)).toEqual([
      "conditions sur le site Finom",
      "sur le site BoursoBank",
    ]);
  });

  it("prime non vérifiée depuis 61 jours : masquée, donc pas de total", () => {
    const tard = new Date("2027-02-19T12:00:00Z");
    expect(primeAffichable(finom, tard)).toBeNull();
    expect(primeAffichable(finom, new Date("2027-02-17T12:00:00Z"))).toBe(250);
    expect(totalPrimes([finom, boursoAvecLien], tard)).toBeNull();
  });

  it("ligne légale solo : une seule, émetteur cité, aucune date", () => {
    const l = ligneLegale([finom]);
    expect(l.debut).toBe("Lien de parrainage · offre de Finom Payments B.V., ");
    expect(l.liens).toEqual([{ url: finom.conditionsUrl, texte: "conditions sur le site Finom" }]);
    expect(l.debut).not.toMatch(/20\d\d|sous réserve|en vigueur/);
  });

  it("repère Plausible invalide : chaîne vide", () => {
    expect(classeEvenementPartenaire("Fin om", "rail")).toBe("");
    expect(classeEvenementPartenaire("finom", "x".repeat(41))).toBe("");
    expect(classeEvenementPartenaire("finom", "rail")).toBe(
      "plausible-event-name=Partenaire+clic plausible-event-partenaire=finom plausible-event-place=rail",
    );
  });

  it("PARRAINAGE_BLOC=off : inactif ; sinon actif", () => {
    expect(parrainageActif({ PARRAINAGE_BLOC: "off" })).toBe(false);
    expect(parrainageActif({ PARRAINAGE_BLOC: "on" })).toBe(true);
    expect(parrainageActif({})).toBe(true);
  });

  it("liens en https, aucun secret", () => {
    for (const o of OFFRES_PARRAINAGE) expect(o.lien.startsWith("https://")).toBe(true);
    expect(OFFRE_SYSTEME_IO.lien.startsWith("https://")).toBe(true);
  });

  it("textes : pas de « ! », ni UE, ni étranger, ni Axion-IA seul, ni « banque » pour Finom", () => {
    const textes = JSON.stringify([OFFRES_PARRAINAGE, OFFRE_SYSTEME_IO]);
    expect(textes).not.toContain("!");
    expect(textes).not.toMatch(/\bUE\b/);
    expect(textes).not.toMatch(/étranger/i);
    expect(textes).not.toMatch(/Axion-IA(?!\.com)/);
    expect(JSON.stringify(finom)).not.toMatch(/banque/i);
  });
});
