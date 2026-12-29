/** Aucune source publique : ni le stratège ni la porte (B11) n'arrêtent l'article pour cela. */
import { describe, expect, it } from "vitest";
import { strategeBrief, EXEMPLE_JSON_STRATEG, type EntreeStrateg } from "./strateg-brief";
import { CompteurCout, type AppelModele } from "./commun";
import { causesB11 } from "../../porte-qualite/criteres/completude";
import { contenuDepuisSortie } from "../../porte-qualite/observation";
import { REGLAGES_PAR_DEFAUT } from "../../porte-qualite/reglages";
import type { ContextePorte } from "../../porte-qualite/types";

const entree = {
  besoin: {
    question: EXEMPLE_JSON_STRATEG.h1,
    origine: "plan-editorial",
    reference: "plan365:v1:123",
  },
  noteTerrain: null,
  questionsConnues: [],
  donneePropreDisponible: false,
  urlSite: "https://axion-ia.com",
  urlCouvrante: () => null,
  pageProprietaire: () => null,
} as unknown as EntreeStrateg;

const sansSource = {
  ...EXEMPLE_JSON_STRATEG,
  pagesLues: [],
  questions: [EXEMPLE_JSON_STRATEG.questions[0]],
  faqPrevue: [],
  planHn: [1, 2, 3, 4, 5].map((n) => ({
    type: "informatif",
    intitule: `Quel délai de paiement pour la facture numéro ${n} ?`,
    question: 0,
    blocAttendu: null,
  })),
  apportsReserves: [
    { type: "A", description: "Exemple type étiqueté." },
    { type: "C", description: "Angle propre aux PME françaises." },
  ],
};

function sequence(reponses: unknown[]) {
  const systemes: string[] = [];
  const appel: AppelModele = async (r) => {
    systemes.push(r.system);
    return {
      texte: JSON.stringify(reponses[Math.min(systemes.length - 1, reponses.length - 1)]),
      coutUsd: 0,
      sources: [],
    };
  };
  return { appel, systemes };
}

describe("stratège sans aucune source publique", () => {
  it("brief gardé, même sans fait à collecter", async () => {
    const { appel } = sequence([{ ...sansSource, faitsACollecter: ["Quelle règle ?"] }]);
    const r = await strategeBrief(entree, appel, new CompteurCout());
    expect(r.verdict === "brief_invalide" ? r.problemes : r.verdict).toBe("brief_pret");
  });

  it("pas_d_angle faute de source : une relance demande le brief sans source", async () => {
    const { appel, systemes } = sequence([
      { verdict: "pas_d_angle", raison: "Aucune source.", aucuneSourcePublique: true },
      sansSource,
    ]);
    const r = await strategeBrief(entree, appel, new CompteurCout());
    expect(systemes[1]).toContain("faute de source publique");
    expect(r.verdict).toBe("brief_pret");
  });
});

describe("porte B11 : sources externes", () => {
  const causes = (chaine?: object) => {
    const c = contenuDepuisSortie("blog_article", {
      title: "t",
      bodyHtml: "<h2>a</h2><p>b</p>",
      ...(chaine ? { chaine } : {}),
    })!;
    const x = { hotesInternes: ["axion-ia.com"] } as unknown as ContextePorte;
    return causesB11(c, x, REGLAGES_PAR_DEFAUT).filter((k) => k.raison.startsWith("Sources"));
  };

  it("dossier sans assez de sources : noté, jamais bloquant", () => {
    expect(causes({ sourcesDossier: 0 })).toEqual([
      expect.objectContaining({ nature: "forme", legere: true }),
    ]);
  });

  it("sans ce marqueur, ou dossier suffisant : inchangé (fond)", () => {
    for (const chaine of [undefined, { sourcesDossier: 2 }]) {
      expect(causes(chaine)).toEqual([expect.objectContaining({ nature: "fond", legere: false })]);
    }
  });
});
