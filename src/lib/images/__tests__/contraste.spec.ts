// @vitest-environment node
import { describe, expect, it } from "vitest";

import * as charte from "../charte";
import { SEUIL_CONTRASTE, estBleu, pairesDepuisArbre, rapportContraste } from "../contraste";

import { arbresDeToutes } from "./aide";

describe("contraste WCAG", () => {
  it("le calcul retrouve les valeurs de la charte (§ 5.4)", () => {
    expect(rapportContraste("#b23f16", "#faf8f3")).toBeCloseTo(5.47, 1);
    expect(rapportContraste("#f2c867", "#2a2520")).toBeCloseTo(9.56, 1);
    expect(rapportContraste("#e5a419", "#faf8f3")).toBeCloseTo(2.05, 1);
  });

  it(`tout texte de toute fixture atteint ${SEUIL_CONTRASTE}:1`, async () => {
    let n = 0;
    for (const r of await arbresDeToutes()) {
      for (const p of pairesDepuisArbre(r.arbre)) {
        n += 1;
        expect(
          p.rapport,
          `${r.role}/${r.nom} : « ${p.texte} » ${p.couleur} sur ${p.fond}`,
        ).toBeGreaterThanOrEqual(SEUIL_CONTRASTE);
      }
    }
    expect(n).toBeGreaterThan(40);
  });

  it("les trois familles de personnes passent aussi, sur tous les formats", async () => {
    const familles = new Set<string>();
    for (const format of ["partage", "carre", "story"] as const) {
      for (const r of (await arbresDeToutes(format)).filter((x) => x.role === "collaborateur")) {
        familles.add(String(r.donnees.famille));
        for (const p of pairesDepuisArbre(r.arbre)) {
          expect(p.rapport, `${format}/${r.nom} : « ${p.texte} »`).toBeGreaterThanOrEqual(
            SEUIL_CONTRASTE,
          );
        }
      }
    }
    expect([...familles].sort()).toEqual(["elle", "lui", "neutre"]);
  });

  it("les textes d'accent de chaque touche passent sur ivoire et sur mocha / encre", () => {
    for (const [nom, t] of Object.entries(charte.TOUCHES)) {
      expect(
        rapportContraste(t.surIvoire, charte.IVOIRE),
        `${nom} sur ivoire`,
      ).toBeGreaterThanOrEqual(SEUIL_CONTRASTE);
      expect(
        rapportContraste(t.surSombre, charte.MOCHA),
        `${nom} sur mocha`,
      ).toBeGreaterThanOrEqual(SEUIL_CONTRASTE);
      expect(
        rapportContraste(t.surSombre, charte.ENCRE),
        `${nom} sur encre`,
      ).toBeGreaterThanOrEqual(SEUIL_CONTRASTE);
    }
  });

  it("aucun bleu dans les couleurs de l'image (teinte 170° à 260°)", () => {
    const couleurs = [
      ...Object.values(charte.COULEURS_SOCLE),
      ...Object.values(charte.FAMILLES).flatMap((f) => Object.values(f)),
      ...Object.values(charte.FONDATEUR),
      ...Object.values(charte.TOUCHES).flatMap((t) => [
        t.aplat,
        t.surIvoire,
        t.surSombre,
        t.doux,
        ...t.formes,
      ]),
    ];
    expect(couleurs.length).toBeGreaterThan(40);
    for (const c of couleurs) expect(estBleu(c), c).toBe(false);
  });

  it("le bleu `primary` du socle n'est pas réexporté", () => {
    expect(Object.keys(charte.COULEURS_SOCLE).some((k) => k.startsWith("primary"))).toBe(false);
  });
});
