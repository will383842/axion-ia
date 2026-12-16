// @vitest-environment node
import { describe, expect, it } from "vitest";

import { altsDeArbre, textesDeArbre } from "../contraste";
import { TOUTES_LES_FIXTURES } from "../fixtures";
import { MOTS_IMAGE_MAX, MOTS_TITRE_MAX, SCHEMAS, compterMots, verifierTexte } from "../regles";

import { arbresDeToutes } from "./aide";

const MAUVAIS = [
  "Nos apporteurs d'affaires",
  "Un consultant indépendant",
  "Une freelance IA",
  "Un commercial dédié",
  "Notre réseau de partenaires",
  "Une mise en relation rapide",
  "Image générée par IA",
  "Résultat garanti",
  "Expert depuis 2023",
  "Passez à l'IA !",
  "Offre sur Unsplash",
  "Il vous reste trois jours",
  "Dernière chance",
  "Un tarif attractif",
  "Pour 500 euros",
  "Tu peux nous écrire",
];

describe("mots interdits dans toute image", () => {
  it.each(MAUVAIS)("refuse : %s", (texte) => {
    expect(verifierTexte(texte, { role: "service" }).length).toBeGreaterThan(0);
  });

  it("« réseaux sociaux » reste permis (alt), « réseau » seul non", () => {
    expect(
      verifierTexte("Publication pour les réseaux sociaux", { role: "article", alt: true }),
    ).toEqual([]);
    expect(verifierTexte("Notre réseau", { role: "article" }).length).toBeGreaterThan(0);
  });

  it("aucun texte ni alt de fixture n'est fautif", async () => {
    for (const r of await arbresDeToutes()) {
      for (const t of [...textesDeArbre(r.arbre), ...altsDeArbre(r.arbre), r.alt]) {
        const source = typeof r.donnees.source === "string" ? r.donnees.source : undefined;
        expect(
          verifierTexte(t, { role: r.role, source, alt: true }),
          `${r.role}/${r.nom} : « ${t} »`,
        ).toEqual([]);
      }
    }
  });

  it("le schéma refuse des données qui portent un mot interdit", () => {
    expect(SCHEMAS.service.safeParse({ titre: "Nos apporteurs partout" }).success).toBe(false);
    expect(
      SCHEMAS.service.safeParse({
        titre: "Audit sans jargon",
        sousTitre: "Un indépendant vous aide",
      }).success,
    ).toBe(false);
    expect(SCHEMAS.service.safeParse({ titre: "Audit sans jargon" }).success).toBe(true);
  });

  it(`titre ${MOTS_TITRE_MAX} mots au plus, image ${MOTS_IMAGE_MAX} mots au plus`, async () => {
    for (const f of TOUTES_LES_FIXTURES) {
      const titre = f.donnees.titre;
      if (typeof titre === "string")
        expect(compterMots(titre), `${f.role}/${f.nom}`).toBeLessThanOrEqual(MOTS_TITRE_MAX);
    }
    for (const r of await arbresDeToutes()) {
      const mots = textesDeArbre(r.arbre).reduce((n, t) => n + compterMots(t), 0);
      expect(mots, `${r.role}/${r.nom} : ${mots} mots`).toBeLessThanOrEqual(MOTS_IMAGE_MAX);
    }
    expect(
      SCHEMAS.service.safeParse({ titre: "un deux trois quatre cinq six sept huit neuf" }).success,
    ).toBe(false);
  });

  it("un seul mot d'accent, et c'est un mot du titre", () => {
    expect(
      SCHEMAS.service.safeParse({ titre: "Audit sans jargon", accent: "absent" }).success,
    ).toBe(false);
    expect(
      SCHEMAS.service.safeParse({ titre: "Audit sans jargon", accent: "sans jargon" }).success,
    ).toBe(false);
    expect(
      SCHEMAS.service.safeParse({ titre: "Audit sans jargon", accent: "jargon" }).success,
    ).toBe(true);
  });
});
