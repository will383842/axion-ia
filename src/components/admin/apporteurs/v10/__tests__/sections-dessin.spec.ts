import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { PAGES_DU_DESSIN, type PagesDuDessin } from "../pages-livrees";
import { resoudre, sectionsConsoleV10, type SectionBarre } from "../sections";

const BASE = {
  challengesActifs: true,
  pilotageActif: true,
  annee: 2027,
  peutFacturer: true,
  paliersActifs: true,
  peutValiderPrime: true,
  natureActive: true,
};
const TOUTES: PagesDuDessin = { versement: true, messages: true, avenants: true, primes: true };
const AUCUNE: PagesDuDessin = { versement: false, messages: false, avenants: false, primes: false };

const libelles = (sections: ReadonlyArray<SectionBarre>, cle: string) => {
  const s = sections.find((x) => x.cle === cle)!;
  return { pages: s.pages.map((p) => p.libelle), autres: s.autres.map((p) => p.libelle) };
};

describe("barre de section : nouveau dessin", () => {
  it("sans `dessin`, la barre d'avant (cinq onglets d'état, « Commissions » en tête d'argent)", () => {
    const s = sectionsConsoleV10(BASE);
    expect(libelles(s, "apporteurs").pages).toHaveLength(5);
    expect(libelles(s, "argent").pages[0]).toBe("Commissions");
    expect(libelles(s, "argent").pages).not.toContain("Versement du mois");
  });

  it("pages livrées : l'ordre de la maquette", () => {
    const s = sectionsConsoleV10({ ...BASE, dessin: TOUTES, peutVoirPagesWeb: true });
    expect(libelles(s, "apporteurs").pages).toEqual([
      "Apporteurs",
      "Messages",
      "Avenants",
      "Pages web",
      "Photos",
    ]);
    expect(libelles(s, "argent")).toEqual({
      pages: ["Versement du mois", "Commissions", "Relevés", "Comptes bancaires", "Mon mois"],
      autres: ["Journal des autofactures", "Paiements sortants (DAS2)"],
    });
    expect(libelles(s, "challenges")).toEqual({
      pages: ["Challenges", "Primes à valider", "Calendrier", "Budget des primes"],
      autres: [
        "Origine des ventes",
        "État du programme",
        "Réglages des challenges",
        "Gagnants et récompenses",
      ],
    });
  });

  it("pages pas encore livrées : onglets cachés ; droits toujours respectés", () => {
    const s = sectionsConsoleV10({ ...BASE, dessin: AUCUNE });
    expect(libelles(s, "apporteurs").pages).toEqual(["Apporteurs", "Photos"]);
    expect(libelles(s, "argent").pages[0]).toBe("Commissions");
    expect(libelles(s, "challenges").pages).not.toContain("Primes à valider");
    const sansDroit = sectionsConsoleV10({
      ...BASE,
      peutValiderPrime: false,
      peutFacturer: false,
      dessin: TOUTES,
    });
    expect(libelles(sansDroit, "challenges").pages).toEqual(["Challenges"]);
    expect(libelles(sansDroit, "apporteurs").pages).not.toContain("Photos");
    const lecteur = sectionsConsoleV10({ ...BASE, rubriqueOuverte: false, dessin: TOUTES });
    expect(lecteur.map((x) => x.cle)).toEqual(["pilotage", "challenges"]);
  });

  it("« À traiter » et « Pilotage » sont seuls : ni onglets d'« Apporteurs », ni maillon répété", () => {
    const s = sectionsConsoleV10({ ...BASE, dessin: TOUTES });
    for (const chemin of ["/apporteurs/a-traiter", "/apporteurs/pilotage"]) {
      const r = resoudre(s, chemin);
      expect(r.section.seule, chemin).toBe(true);
      expect(r.section.pages).toHaveLength(1);
    }
    expect(resoudre(s, "/apporteurs").section.seule).toBeUndefined();
    // Réglage éteint : rien de neuf.
    const avant = sectionsConsoleV10(BASE);
    expect(avant.some((x) => x.seule || x.cle === "a-traiter")).toBe(false);
  });

  it("niveaux éteints : « Primes à valider » reste proposé à qui les valide", () => {
    const s = sectionsConsoleV10({ ...BASE, paliersActifs: false, dessin: TOUTES });
    expect(libelles(s, "challenges").pages).toEqual(["Challenges", "Primes à valider"]);
  });

  it("le chemin courant marque le bon onglet neuf", () => {
    const s = sectionsConsoleV10({ ...BASE, dessin: TOUTES });
    expect(resoudre(s, "/apporteurs/challenges/primes").page?.cle).toBe("primes");
    expect(resoudre(s, "/apporteurs/versement").page?.cle).toBe("versement");
    expect(resoudre(s, "/apporteurs/mon-mois").page?.cle).toBe("mon-mois");
    expect(resoudre(s, "/apporteurs/commissions").page?.cle).toBe("commissions");
    expect(resoudre(s, "/apporteurs/abc-123").page?.cle).toBe("liste");
  });

  it("un onglet déclaré livré a bien sa page", () => {
    const racine = path.join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]");
    const adresses = {
      versement: "apporteurs/versement",
      messages: "apporteurs/messages",
      avenants: "apporteurs/avenants",
      primes: "apporteurs/challenges/primes",
    } as const;
    for (const [cle, chemin] of Object.entries(adresses)) {
      expect(PAGES_DU_DESSIN[cle as keyof PagesDuDessin], chemin).toBe(
        existsSync(path.join(racine, chemin, "page.tsx")),
      );
    }
  });
});
