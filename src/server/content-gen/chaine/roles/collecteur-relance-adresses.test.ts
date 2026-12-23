import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele, type SourceLue } from "./commun";
import { MARQUE_DESACCORD, collecterFaits } from "./collecteur-faits";

const page = (url: string, texte: string): SourceLue => ({ url, titre: "t", texte });
const pages = [
  page(
    "https://www.insee.fr/a?vue=longue&annee=2026",
    "Le délai est fixé à trente jours pour tous. Publié en 2026.",
  ),
  page(
    "https://www.economie.gouv.fr/b",
    "Le délai est fixé à soixante jours pour tous. Publié en 2026.",
  ),
  page("https://www.cnil.fr/c", "La CNIL recommande d'informer les personnes. Publié en 2026."),
  page("https://insee.fr/d", "Une autre page dit quarante jours pour tous. Publié en 2026."),
];
const fait = (i: number, extrait: string, o: Record<string, unknown> = {}) => ({
  enonce: extrait,
  valeur: null,
  extrait,
  url: pages[i]!.url,
  editeur: "Éditeur",
  datePublication: "2026-03-10",
  confiance: "haute",
  texteReference: false,
  ...o,
});
const A = "Le délai est fixé à trente jours pour tous.";
const B = "Le délai est fixé à soixante jours pour tous.";
const C = "La CNIL recommande d'informer les personnes.";

/** 1re passe : deux faits seulement (dossier incomplet) ; la relance apporte le troisième. */
async function collecterAvecRelance() {
  const consignes: string[] = [];
  const appel: AppelModele = async (requete) => {
    consignes.push(requete.user);
    const faits =
      consignes.length === 1
        ? [fait(0, A), fait(2, C)]
        : [fait(1, B, { contreditUrl: pages[0]!.url })];
    return { texte: JSON.stringify({ faits }), coutUsd: 0.1, sources: pages };
  };
  const resultat = await collecterFaits(
    {
      sujet: "s",
      questionsFactuelles: ["q"],
      sujetSensible: false,
      maintenant: new Date("2026-11-27T10:00:00Z"),
    },
    appel,
    new CompteurCout(),
  );
  return { resultat, consignes };
}

describe("relance du collecteur : adresses des faits déjà retenus", () => {
  it("la consigne de relance donne l'URL complète de chaque fait et rappelle contreditUrl", async () => {
    const { consignes } = await collecterAvecRelance();
    expect(consignes).toHaveLength(2);
    expect(consignes[1]).toContain(pages[0]!.url);
    expect(consignes[1]).toContain(pages[2]!.url);
    expect(consignes[1]).toContain("contreditUrl l'une de ces adresses");
  });

  it("contradiction déclarée à la relance : les deux faits sont marqués", async () => {
    const { resultat } = await collecterAvecRelance();
    expect(resultat.faits.map((f) => f.enonce.startsWith(MARQUE_DESACCORD))).toEqual([
      true,
      false,
      true,
    ]);
    expect(resultat.desaccordsSansPaire).toEqual([]);
  });
});
