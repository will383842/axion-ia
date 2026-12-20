import { describe, expect, it } from "vitest";
import {
  OFFRES_PARRAINAGE,
  OFFRE_SYSTEME_IO,
  type OffrePartenaire,
} from "@/content/partenaires/offres";
import {
  classeEvenementPartenaire,
  ligneReserve,
  modeParrainage,
  offresVisibles,
  parrainageActif,
  primeAffichable,
  totalPrimes,
} from "@/lib/partenaires/offres-visibles";

const AUJOURDHUI = new Date("2026-12-20T12:00:00Z");
const finom = OFFRES_PARRAINAGE[0];
const bourso = OFFRES_PARRAINAGE[1];
const boursoAvecLien: OffrePartenaire = { ...bourso, lien: "https://exemple.test/bourso" };

describe("offres de parrainage", () => {
  it("lien BoursoBank vide : solo, Finom seul, aucun total", () => {
    expect(modeParrainage(AUJOURDHUI)).toBe("solo");
    expect(offresVisibles(AUJOURDHUI).map((o) => o.id)).toEqual(["finom"]);
    expect(totalPrimes(offresVisibles(AUJOURDHUI), AUJOURDHUI)).toBeNull();
  });

  it("deux liens : duo, total de 430", () => {
    const deux = [finom, boursoAvecLien];
    expect(totalPrimes(deux, AUJOURDHUI)).toBe(430);
    expect(ligneReserve("duo", "2026-12-20")).toContain("Finom ou BoursoBank");
  });

  it("prime non vérifiée depuis 61 jours : masquée, donc pas de total", () => {
    const tard = new Date("2027-02-19T12:00:00Z");
    expect(primeAffichable(finom, tard)).toBeNull();
    expect(primeAffichable(finom, new Date("2027-02-17T12:00:00Z"))).toBe(250);
    expect(totalPrimes([finom, boursoAvecLien], tard)).toBeNull();
  });

  it("la petite ligne est datée en français", () => {
    expect(ligneReserve("solo", "2026-12-20")).toBe(
      "Offre en vigueur au 20 décembre 2026, sous réserve de modification par Finom · lien de parrainage",
    );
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
    for (const o of OFFRES_PARRAINAGE)
      expect(o.lien === "" || o.lien.startsWith("https://")).toBe(true);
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
