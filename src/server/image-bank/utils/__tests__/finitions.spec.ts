// @vitest-environment node
// G9-9 — titres jamais coupés au milieu d'un mot, descriptions finies, auteur des fichiers.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { AUTEUR_FICHIERS, ficheFinie, finirSurPhrase } from "../finitions";
import { cleanImageTitle } from "../title";

describe("cleanImageTitle", () => {
  it.each(["| Axion-I", "| Axion-", "| Axion", "| Axio", "| Ax", "|"])(
    "retire le suffixe de marque tronqué : %s",
    (fin) => {
      expect(cleanImageTitle(`Compte-rendu IA : du chaos à l'essentiel ${fin}`)).toBe(
        "Compte-rendu IA : du chaos à l'essentiel",
      );
    },
  );

  it("ne laisse pas de mot de liaison après la coupe", () => {
    expect(
      cleanImageTitle("Tableau de bord des ventes pour dirigeants de petites et moyennes sociétés"),
    ).toBe("Tableau de bord des ventes pour dirigeants de petites");
  });
});

describe("finirSurPhrase", () => {
  const debut = "Les entreprises adoptent l'IA. Découvrez les gains concrets pour votre équipe.";

  it("retire la phrase coupée", () => {
    expect(finirSurPhrase(`${debut} Faites auditer votre maturité avec`, 100)).toBe(debut);
  });

  it("sans phrase complète, s'arrête à la dernière virgule", () => {
    expect(
      finirSurPhrase("Formations pratiques pour les équipes de direction, avec des cas conc", 60),
    ).toBe("Formations pratiques pour les équipes de direction.");
  });

  it("ajoute le point à un texte court et laisse un texte ponctué", () => {
    expect(finirSurPhrase("Quatre règles actives")).toBe("Quatre règles actives.");
    expect(finirSurPhrase("Message : « Tout est prêt. »")).toBe("Message : « Tout est prêt. »");
    expect(finirSurPhrase("")).toBe("");
  });
});

describe("ficheFinie", () => {
  const base = {
    title: "Veille des marchés publics | Axion-IA",
    alt: "Tableau de veille",
    caption: null,
    description: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
  };

  it("remplace un titre social coupé à 90 signes", () => {
    const ogTitle = `${"Veille des marchés publics : ".padEnd(86, "x ")} ava`;
    expect(ogTitle).toHaveLength(90);
    expect(ficheFinie({ ...base, ogTitle }).ogTitle).toBe("Veille des marchés publics");
  });

  it("complète les descriptions absentes à partir de l'alt", () => {
    const fiche = ficheFinie(base);
    expect(fiche.metaDescription).toBe("Tableau de veille.");
    expect(fiche.ogDescription).toBe("Tableau de veille.");
    expect(fiche.description).toBeNull();
  });
});

describe("métadonnées des fichiers", () => {
  it("l'auteur est « Axion IA SAS »", () => {
    expect(AUTEUR_FICHIERS).toBe("Axion IA SAS");
    const worker = readFileSync(
      join(process.cwd(), "src/server/queue/workers/image-bank-auto-convert-worker.ts"),
      "utf8",
    );
    expect(worker).toContain("Artist: AUTEUR_FICHIERS");
    expect(worker).not.toMatch(/Artist: "/);
  });
});
