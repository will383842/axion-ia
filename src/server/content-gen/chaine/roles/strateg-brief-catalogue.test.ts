/**
 * C45 : la matière du catalogue (situations types) compte pour le stratège sur un titre du plan 2027.
 * Reproduit le titre C502, abandonné `pas_de_matiere` avant que les situations n'arrivent au stratège.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele, type SourceLue } from "./commun";
import { strategeBrief, CONSIGNE_SITUATIONS_CATALOGUE, type EntreeStrateg } from "./strateg-brief";
import { besoinDepuisSujetPlan365 } from "../branchement/adaptateurs";
import { TITRES_2027_PRIORITE } from "../../plan-365/titres-2027-donnees";

const sujet = TITRES_2027_PRIORITE.find((t) => t.id === "C502")!;
const PAGE: SourceLue[] = [
  {
    url: "https://entreprendre.service-public.fr/vosdroits/F1",
    titre: "Seuil de rentabilité",
    texte: Array.from({ length: 900 }, (_, i) => `mot${i}`).join(" "),
  },
];

const reponseModele = (o: Record<string, unknown> = {}) => ({
  verdict: "brief",
  intention: "informational",
  gabaritCible: "guide",
  motCle: sujet.motCle,
  h1: sujet.question,
  lecteur: { profil: "pme", metier: "dirigeant de PME de services" },
  angleUnique: "Un calcul détaillé sur un exemple type, étiqueté comme exemple.",
  lacunesConcurrents: ["aucun exemple chiffré"],
  pagesLues: [{ url: PAGE[0]!.url, format: "guide-etapes" }],
  questions: [
    {
      question: sujet.question,
      origine: "plan-editorial",
      reference: `plan365:v1:${sujet.id}`,
      principale: true,
    },
  ],
  faitsACollecter: ["Quelle est la formule du seuil de rentabilité ?"],
  planHn: [
    "Quelle est la formule du seuil de rentabilité ?",
    "Comment distinguer charges fixes et variables ?",
    "Comment calculer la marge sur coûts variables ?",
    "Que faire une fois le seuil connu ?",
  ].map((intitule) => ({ type: "informatif", intitule, question: null, blocAttendu: null })),
  faqPrevue: [],
  apportsReserves: [{ type: "A", description: "Exemple type de calcul, étiqueté comme exemple." }],
  appelAction: "diagnostic",
  liensInternes: [],
  cluster: "pilotage",
  requetesSecondaires: ["calcul seuil rentabilité", "point mort", "marge sur coûts variables"],
  champSemantique: ["charges fixes"],
  entites: ["PME"],
  ...o,
});

const modele = (o: Record<string, unknown> = {}, src: SourceLue[] = PAGE) => {
  const vus: Array<{ system: string; user: string }> = [];
  const appel: AppelModele = async (req) => {
    vus.push({ system: req.system, user: req.user });
    return { texte: JSON.stringify(reponseModele(o)), coutUsd: 0.26, sources: src };
  };
  return { appel, vus };
};

/** Entrée complète du stratège pour un sujet du plan (les ports réels sont remplacés par des doublures). */
function entreeDe(id = "c-1"): EntreeStrateg {
  return {
    ...besoinDepuisSujetPlan365(sujet, id).strateg,
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    urlSite: "https://axion-ia.com",
  };
}

describe("C45 : matière du catalogue pour le stratège (titre C502)", () => {
  const avant = process.env.CONTENU_SITUATIONS_V1;
  beforeEach(() => {
    process.env.CONTENU_SITUATIONS_V1 = "true";
  });
  afterEach(() => {
    if (avant === undefined) delete process.env.CONTENU_SITUATIONS_V1;
    else process.env.CONTENU_SITUATIONS_V1 = avant;
  });

  it("C502, un seul apport A et une page lue : brief_pret, apport C du catalogue ajouté par le code", async () => {
    const strateg = entreeDe();
    expect(strateg.contextePlan?.situations).toBeTruthy();
    const { appel, vus } = modele();
    const r = await strategeBrief(strateg, appel, new CompteurCout());
    expect(r.verdict).toBe("brief_pret");
    if (r.verdict !== "brief_pret") return;
    const c = r.structure.apportsReserves.find((a) => a.type === "C");
    expect(c?.description).toContain("Situations types du catalogue Axion-IA.com : PI-38");
    expect(r.avertissements).toContain("apport_c_situations_catalogue_ajoute");
    expect(vus[0]!.system).toContain(CONSIGNE_SITUATIONS_CATALOGUE);
    expect(vus[0]!.user).toContain("plan-situations");
  });

  it("le modèle a déjà réservé un C : le code n'en ajoute pas", async () => {
    const strateg = entreeDe();
    const { appel } = modele({
      apportsReserves: [
        { type: "A", description: "Exemple type étiqueté." },
        { type: "C", description: "Calendrier français des obligations." },
      ],
    });
    const r = await strategeBrief(strateg, appel, new CompteurCout());
    expect(r.verdict).toBe("brief_pret");
    if (r.verdict === "brief_pret") {
      expect(r.structure.apportsReserves.filter((a) => a.type === "C")).toHaveLength(1);
      expect(r.avertissements ?? []).not.toContain("apport_c_situations_catalogue_ajoute");
    }
  });

  it("situations fournies, faits vides, une page lue : pas de refus, le collecteur reçoit les questions du brief", async () => {
    const strateg = entreeDe();
    const { appel } = modele({ faitsACollecter: [] });
    const r = await strategeBrief(strateg, appel, new CompteurCout());
    expect(r.verdict).toBe("brief_pret");
    if (r.verdict === "brief_pret") {
      expect(r.structure.faitsACollecter.length).toBeGreaterThan(0);
      expect(r.structure.faitsACollecter[0]).toContain(sujet.question);
    }
  });

  it("sans situations (interrupteur éteint) : la règle B07 d'origine tient, avec diagnostic détaillé", async () => {
    process.env.CONTENU_SITUATIONS_V1 = "false";
    const strateg = entreeDe();
    expect(strateg.contextePlan?.situations).toBeUndefined();
    const { appel } = modele();
    const r = await strategeBrief(strateg, appel, new CompteurCout());
    expect(r.verdict).toBe("pas_de_matiere");
    if (r.verdict === "pas_de_matiere") {
      expect(r.diagnostic).toContain("B07 refusé : apports reçus A (1 type(s) distinct(s))");
      expect(r.diagnostic).toContain("pages lues avec texte : 1");
      expect(r.diagnostic).toContain("faits à collecter : 1");
      expect(r.diagnostic).toContain("situations du catalogue : non");
    }
  });

  it("ni page lue ni situation : refus gardé, avec diagnostic", async () => {
    process.env.CONTENU_SITUATIONS_V1 = "false";
    const strateg = entreeDe();
    const { appel } = modele({}, []);
    const r = await strategeBrief(strateg, appel, new CompteurCout());
    expect(r.verdict).toBe("pas_de_matiere");
    if (r.verdict === "pas_de_matiere") expect(r.diagnostic).toBeTruthy();
  });

  it("situations mais aucune page lue : le brief est gardé (peu de sources n'arrête rien)", async () => {
    const strateg = entreeDe();
    const { appel } = modele({}, []);
    const r = await strategeBrief(strateg, appel, new CompteurCout());
    expect(r.verdict).toBe("brief_pret");
  });

  it("AUD-L33b : un titre avec situations n'est jamais refusé pour apport insuffisant (relance)", async () => {
    const strateg = entreeDe();
    const pages = [1, 2, 3].map((n) => ({ ...PAGE[0]!, url: `https://exemple${n}.fr/page` }));
    const { appel, vus } = modele(
      {
        verdict: "pas_d_angle",
        apportInsuffisant: true,
        raison: "Les trois pages lues disent déjà tout, avec exemple chiffré et calendrier.",
      },
      pages,
    );
    await strategeBrief(strateg, appel, new CompteurCout());
    expect(vus).toHaveLength(2);
    expect(vus[1]!.user).toContain("reponse-precedente");
  });

  it("refus avant tout appel (hors plan 365) : diagnostic présent", async () => {
    const strateg = entreeDe();
    const { appel, vus } = modele();
    const r = await strategeBrief(
      { ...strateg, besoin: { ...strateg.besoin, reference: "autre" } },
      appel,
      new CompteurCout(),
    );
    expect(vus).toHaveLength(0);
    expect(r.verdict).toBe("pas_de_matiere");
    if (r.verdict === "pas_de_matiere") expect(r.diagnostic).toContain("avant tout appel");
  });
});
