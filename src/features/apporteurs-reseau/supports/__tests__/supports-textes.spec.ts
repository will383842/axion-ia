import { describe, expect, it } from "vitest";

import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

import { CATALOGUE_FICHES, ficheServie } from "../catalogue";
import { ficheJourneeIa } from "../fiches/journee-ia";
import { dateDeLaFiche, textesDeLaFiche } from "../fiches";
import { ficheServices } from "../fiches/services";
import { mentionApporteur } from "../mention";
import type { FicheTextes } from "../types";

/** Tout le texte imprimé d'une fiche, à plat. */
function tout(f: FicheTextes): string {
  const b = f.avant.concat(f.apres).flatMap((x) => Object.values(x).filter((v) => v !== x.type));
  return [
    f.titreDocument,
    f.hero.avant,
    f.hero.accent,
    f.hero.apres,
    f.hero.chapo,
    ...f.hero.pastilles,
    f.hero.arche,
    ...f.cartes.flatMap((c) => [c.titre, c.texte, c.pastille ?? ""]),
    ...b,
    f.mise?.gauche ?? "",
    f.mise?.droite ?? "",
  ].join("\n");
}

const FICHES = [
  ["journee-ia", ficheJourneeIa("09/12/2026")],
  ["services", ficheServices()],
] as const;

describe.each(FICHES)("textes de la fiche %s", (_cle, f) => {
  const texte = tout(f);
  it("aucun « ! », aucun mot interdit, jamais « prix ferme » ni « devis ferme »", () => {
    expect(texte).not.toContain("!");
    expect(texte).not.toMatch(/prix ferme|devis ferme/i);
    expect(texte).not.toMatch(/commission|marge|agent commercial|représentant|salarié|freelance/i);
    expect(texte).not.toMatch(/mise en relation|générée par IA|aucun gain garanti/i);
    expect(texte).not.toMatch(/CPF|OPCO|Qualiopi|certifi|financement/i);
    expect(texte).not.toMatch(/Grenoble/i);
  });
  it("« Axion-IA.com » s'écrit en entier (jamais « Axion-IA » seul, hors raison sociale)", () => {
    const sansSociale = texte.replace(/AXION IA SAS/g, "").replace(/axion-ia\.com/gi, "");
    expect(sansSociale).not.toMatch(/Axion-IA\b/i);
  });
  it("le seul montant en euros est celui de la Journée IA (jamais en dur)", () => {
    const prix = formatTierPrice(JOURNEE_IA_TIER);
    const montants = texte.match(/\d[\d\s  ]*\s?€/g) ?? [];
    const attendu = formatTierPrice(JOURNEE_IA_TIER, "fr", { compact: true });
    for (const mt of montants) expect(attendu.replace(/\s/g, "")).toContain(mt.replace(/\s/g, ""));
    expect(prix).toMatch(/€/);
  });
  it("chaque paragraphe tient en 40 mots au plus", () => {
    for (const ligne of texte.split("\n"))
      expect(ligne.split(/\s+/).length).toBeLessThanOrEqual(40);
  });
});

describe("la Journée IA", () => {
  const f = ficheJourneeIa("09/12/2026");
  it("affiche formatTierPrice(JOURNEE_IA_TIER) et « HT par journée »", () => {
    expect(f.hero.pastilles[0]).toBe(formatTierPrice(JOURNEE_IA_TIER));
    expect(tout(f)).toContain("HT par journée");
  });
  it("cite la garantie et sa condition mot pour mot", () => {
    const g = f.apres.find((b) => b.type === "garantie");
    expect(g).toMatchObject({ phrase: `« ${GARANTIE_PHRASE} »`, condition: CONDITION_GARANTIE });
  });
  it("date de la fiche et renvoi vers le tarif à jour", () => {
    expect(f.mise).toEqual({
      gauche: "Tarif à jour : axion-ia.com/fr/journee-ia",
      droite: "Fiche du 09/12/2026",
    });
    expect(dateDeLaFiche(new Date("2026-12-09T10:00:00Z"))).toBe("09/12/2026");
  });
});

describe("les services", () => {
  const f = ficheServices();
  it("quatre tuiles « Sur devis » ; seule la vedette porte un prix", () => {
    expect(f.cartes.map((c) => c.titre)).toEqual([
      "Audit",
      "Formation",
      "Mise en place",
      "Dirigeants",
    ]);
    expect(f.cartes.every((c) => c.pastille === "Sur devis")).toBe(true);
    const vedette = f.avant[0];
    expect(vedette).toMatchObject({ type: "vedette", prix: formatTierPrice(JOURNEE_IA_TIER) });
  });
  it("le Diagnostic IA gratuit de 45 min, sans engagement", () => {
    expect(tout(f)).toContain("Diagnostic IA gratuit");
    expect(tout(f)).toContain("45 min");
    expect(tout(f)).toContain("sans engagement");
  });
});

describe("la mention contractuelle", () => {
  it("identique pour toutes les fiches, accordée par accordDe", () => {
    expect(mentionApporteur("m")).toBe("Apporteur d’affaires indépendant Axion-IA.com");
    expect(mentionApporteur("f")).toBe("Apporteuse d’affaires indépendante Axion-IA.com");
  });
});

describe("le catalogue", () => {
  it("liste blanche : S02 et S03 validées par Will, toute autre clé refusée", () => {
    expect(CATALOGUE_FICHES.map((c) => [c.id, c.cle, c.valideeParWill])).toEqual([
      ["S03", "journee-ia", true],
      ["S02", "services", true],
    ]);
    expect(ficheServie("journee-ia")?.id).toBe("S03");
    for (const cle of ["", "autre", "../carte", "S03", "loi-ia", "constructor", "__proto__"])
      expect(ficheServie(cle)).toBeNull();
  });
  it("chaque entrée du catalogue a ses textes ; une clé inconnue n'en a pas", () => {
    for (const c of CATALOGUE_FICHES) expect(textesDeLaFiche(c.cle)?.cle).toBe(c.cle);
    expect(textesDeLaFiche("loi-ia")).toBeNull();
  });
});
