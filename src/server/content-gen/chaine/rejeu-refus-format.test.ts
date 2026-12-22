/**
 * Rejeu de bout en bout des refus de FORME vus en production sur le stratège (C34 + C27sexies).
 *
 * Faux modèle (rôles simulés comme dans `lot-porte.test.ts`) + VRAIE porte qualité + ports en
 * mémoire. Le stratège est le VRAI (code de lecture, réparation de forme, correction unique) ; seul
 * l'appel au modèle est simulé : zéro appel payant, zéro base.
 *
 * Réponse refusée en production : verdict « brief », intention « informational », gabaritCible
 * « guide », motCle « seuil de rentabilité », avec lecteur sans `metier` (mais `secteur` et
 * `description` en trop), angleUnique > 500 caractères, 7 pages lues, blocAttendu > 100 caractères
 * et faqPrevue écrite en texte au lieu d'index.
 *
 * Trois cas : (1) ces écarts de forme ; (2) un champ obligatoire ABSENT ; (3) un JSON TRONQUÉ à
 * 2 000 caractères. Chacun : coût borné (au plus 2 appels au stratège, jamais de boucle) et issue claire.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("./roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
vi.mock("./roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import { lancerContenu, type Besoin, type PortsChaine } from "./orchestrateur";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import type { AppelModele, ReponseModele, SourceLue } from "./roles/commun";
import { evaluerPorte } from "../porte-qualite/porte";
import { contenuPorteDepuisEntree, sortiePorteDepuisVerdict } from "./branchement/porte-adaptateur";
import { contexteValide, corpsValide, REPONSE_DIRECTE } from "../porte-qualite/__tests__/fixtures";
import { PLAN_COMPLET } from "../plan-365/plan-complet";

const C492 = PLAN_COMPLET.find((s) => s.id === "C492")!;
const MAINTENANT = new Date("2026-11-27T10:00:00Z");

const mots = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");
const sources: SourceLue[] = [
  { url: "https://a.fr/1", titre: "A", texte: mots(1200) },
  { url: "https://b.fr/2", titre: "B", texte: mots(1400) },
  { url: "https://c.fr/3", titre: "C", texte: mots(1600) },
];

const QUESTION = "Comment calculer le seuil de rentabilité d'un projet d'IA ?";
const Q2 = "Quels coûts faut-il compter en plus de la licence ?";
const Q3 = "Combien de temps avant de rentabiliser l'outil ?";

// Corps de la page : les mêmes pièces que la porte juge valides, sans le H1 ni la réponse directe.
const bodyHtml = corpsValide()
  .replace(/<h1>.*<\/h1>\n/, "")
  .replace(`<p>${REPONSE_DIRECTE}</p>\n`, "");
const article = { directAnswer: REPONSE_DIRECTE, bodyHtml, faq: [], h1DansSortieBrute: false };

const besoin = {
  contenuId: "c492",
  sujetSensible: false,
  strateg: {
    besoin: { question: QUESTION, origine: "plan-editorial", reference: "plan n° 12" },
    noteTerrain:
      "Une PME de 40 salariés a d'abord voulu un outil, puis a compris qu'elle devait chiffrer ses coûts réels.",
    questionsConnues: [
      { question: QUESTION, origine: "plan-editorial", reference: "plan n° 12" },
      { question: Q2, origine: "search-console", reference: "requête 1" },
      { question: Q3, origine: "search-console", reference: "requête 2" },
    ],
    donneePropreDisponible: false,
  },
} as unknown as Besoin;

/** Brief VALIDE (forme exacte du schéma) : la réponse que le modèle aurait dû rendre. */
const briefValide = (o: Record<string, unknown> = {}) => ({
  verdict: "brief",
  intention: "informational",
  gabaritCible: "guide",
  motCle: "seuil de rentabilité",
  h1: QUESTION,
  metaTitre: C492.metaTitre,
  lecteur: { profil: "pme", metier: "dirigeant d'une PME de services" },
  angleUnique: "Les pages concurrentes oublient de chiffrer la formation des référents internes.",
  lacunesConcurrents: ["aucune ne chiffre le temps de déploiement"],
  pagesLues: sources.map((s) => ({ url: s.url, format: "analyse" })),
  questions: [
    { question: QUESTION, origine: "plan-editorial", reference: "plan n° 12", principale: true },
    { question: Q2, origine: "search-console", reference: "requête 1" },
    { question: Q3, origine: "search-console", reference: "requête 2" },
  ],
  faitsACollecter: ["Part des PME qui chiffrent leur retour sur investissement IA"],
  planHn: [
    { type: "informatif", intitule: Q2, question: 1, blocAttendu: "liste" },
    { type: "informatif", intitule: Q3, question: 2, blocAttendu: "chiffre" },
    { type: "informatif", intitule: "Quel seuil retenir ?", question: null, blocAttendu: null },
  ],
  faqPrevue: [1, 2],
  apportsReserves: [
    { type: "B", description: "Part des PME qui chiffrent leur ROI (Insee)" },
    { type: "C", description: "Obligations françaises de conservation des justificatifs" },
  ],
  appelAction: "diagnostic",
  liensInternes: ["/fr/contact"],
  cluster: "/fr/contact",
  requetesSecondaires: ["calcul rentabilité ia"],
  champSemantique: ["rentabilité"],
  entites: ["PME"],
  ...o,
});

/** La réponse refusée en production : les six écarts de forme vus dans le journal des refus. */
const reponseRefusee = () =>
  briefValide({
    commentaire: "clé en trop à la racine",
    lecteur: {
      profil: "pme",
      secteur: "services aux entreprises",
      description: "dirigeant de PME",
    },
    angleUnique: "Les pages concurrentes oublient la formation des référents internes. ".repeat(12),
    pagesLues: Array.from({ length: 7 }, (_, i) => ({
      url: i < 3 ? sources[i]!.url : `https://a.fr/extra${i}`,
      format: "analyse",
    })),
    planHn: [
      {
        type: "informatif",
        intitule: Q2,
        question: 1,
        blocAttendu: "une liste détaillée ".repeat(12),
      },
      { type: "informatif", intitule: Q3, question: 2, blocAttendu: "chiffre" },
      { type: "informatif", intitule: "Quel seuil retenir ?", question: null, blocAttendu: null },
    ],
    // « Expected number, received string » : la FAQ écrite en questions et non en index.
    faqPrevue: [Q2, Q3],
  });

/** Faux modèle : seul le stratège (et sa correction) parle ; tout autre rôle serait une faute du test. */
function fauxModele(reponses: Array<string | Record<string, unknown>>, arret?: string) {
  const requetes: Array<{ role: string; schemaJson: unknown; outils?: unknown }> = [];
  const appel: AppelModele = async (req) => {
    requetes.push({ role: req.role, schemaJson: req.schemaJson, outils: req.outils });
    if (req.role !== "strateg") throw new Error(`appel inattendu au rôle ${req.role}`);
    const rep = reponses[Math.min(requetes.length - 1, reponses.length - 1)]!;
    const r: ReponseModele = {
      texte: typeof rep === "string" ? rep : JSON.stringify(rep),
      coutUsd: 0.1,
      sources,
      ...(arret !== undefined ? { arret } : {}),
    };
    return r;
  };
  return { appel, requetes };
}

/** La vraie porte, branchée comme le fait la chaîne, avec un contexte en mémoire. */
const appelerPorteReelle: PortsChaine["appelerPorte"] = async (entree) => {
  const contenu = contenuPorteDepuisEntree(entree, "blog_article", MAINTENANT);
  if (contenu === null) return { etat: "erreur", message: "contenu inexploitable" };
  return { etat: "ok", sortie: sortiePorteDepuisVerdict(evaluerPorte(contenu, contexteValide())) };
};

function ports(appel: AppelModele) {
  const refus: Array<{ role: string; code: string; raison: string; preuve?: string }> = [];
  const deposes: unknown[] = [];
  const p: PortsChaine = {
    appel,
    maintenant: () => MAINTENANT,
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte: appelerPorteReelle,
    enregistrerRefus: async (l) =>
      void refus.push({
        role: l.role,
        code: l.code,
        raison: l.raison,
        ...(l.preuve !== undefined ? { preuve: l.preuve } : {}),
      }),
    journaliser: async () => undefined,
    deposerEnRelecture: async (c) => void deposes.push(c),
  };
  return { p, refus, deposes };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"]) {
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  }
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_complet",
    faits: [],
    ecartes: [],
    raison: null,
  } as never);
  vi.mocked(redigerArticle).mockResolvedValue({
    verdict: "redige",
    article,
    problemes: [],
  } as never);
  vi.mocked(critiquerArticle).mockResolvedValue({
    verdict: "ok",
    notes: {},
    corrections: [],
  } as never);
  vi.mocked(verifierFaits).mockResolvedValue({
    verdict: "verifie",
    tableau: [],
    corrections: [],
    liensMorts: [],
    codeRefus: null,
  } as never);
  vi.mocked(editerForme).mockResolvedValue({
    verdict: "inchange",
    article,
    motifRejet: null,
    renvoiR4: [],
    problemesResiduels: [],
    avertissements: [],
  } as never);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("rejeu des refus de forme du stratège : le modèle ne fait plus abandonner pour la forme", () => {
  it("(1) la réponse refusée en production : réparée par le code, UN appel, l'article passe en relecture", async () => {
    const { appel, requetes } = fauxModele([reponseRefusee()]);
    const { p, refus, deposes } = ports(appel);
    const r = await lancerContenu(besoin, p);
    // Un écart de forme réparable n'abandonne plus et ne coûte aucune relance.
    expect(requetes).toHaveLength(1);
    expect(requetes[0]?.role).toBe("strateg");
    // Le format est imposé dès le premier appel (schéma JSON du rôle).
    expect(requetes[0]?.schemaJson).toBeDefined();
    expect(refus.filter((x) => x.role === "strateg")).toEqual([]);
    expect(collecterFaits).toHaveBeenCalledTimes(1); // la chaîne est passée au-delà du stratège
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(deposes).toHaveLength(1);
  });

  it("(2a) champ obligatoire ABSENT (lecteur.metier, rien pour le remplir) : UNE relance au format imposé, puis brief prêt", async () => {
    const sansMetier = briefValide({ lecteur: { profil: "pme" } });
    const { appel, requetes } = fauxModele([sansMetier, briefValide()]);
    const { p, refus } = ports(appel);
    const r = await lancerContenu(besoin, p);
    expect(requetes).toHaveLength(2); // 1 appel + 1 correction, jamais plus
    expect(requetes[1]?.schemaJson).toBeDefined(); // la relance porte le format imposé
    expect(requetes[1]?.outils).toBeUndefined(); // et ne rouvre pas les outils payants
    expect(refus.filter((x) => x.role === "strateg")).toEqual([]);
    expect(r).toMatchObject({ issue: "a_relire" });
  });

  it("(2b) champ obligatoire ABSENT et relance sans effet : abandon motivé après 2 appels, jamais de boucle", async () => {
    const sansMetier = briefValide({ lecteur: { profil: "pme" } });
    const { appel, requetes } = fauxModele([sansMetier]); // la correction répète la même faute
    const { p, refus } = ports(appel);
    const r = await lancerContenu(besoin, p);
    expect(requetes).toHaveLength(2);
    expect(r).toMatchObject({ issue: "abandonne", code: "autre", etatAtteint: "brief" });
    if (r.issue === "abandonne") expect(r.raison).toMatch(/Brief illisible.*metier/);
    expect(collecterFaits).not.toHaveBeenCalled();
    const ligne = refus.find((x) => x.role === "strateg");
    expect(ligne?.code).toBe("autre");
    expect(ligne?.preuve ?? "").toContain("metier"); // le diagnostic dit POURQUOI
  });

  it("(3a) JSON TRONQUÉ à 2 000 caractères : UNE relance « plus courte et complète », puis brief prêt", async () => {
    const complet = JSON.stringify(reponseRefusee());
    expect(complet.length).toBeGreaterThan(2000);
    const tronque = complet.slice(0, 2000);
    const { appel, requetes } = fauxModele([tronque, briefValide()], undefined);
    const { p, refus } = ports(appel);
    const r = await lancerContenu(besoin, p);
    expect(requetes).toHaveLength(2);
    expect(requetes[1]?.schemaJson).toBeDefined();
    expect(refus.filter((x) => x.role === "strateg")).toEqual([]);
    expect(r).toMatchObject({ issue: "a_relire" });
  });

  it("(3b) JSON TRONQUÉ aussi à la relance : abandon motivé (illisible), 2 appels au plus, jamais de boucle", async () => {
    const tronque = JSON.stringify(reponseRefusee()).slice(0, 2000);
    const { appel, requetes } = fauxModele([tronque], "max_tokens");
    const { p, refus } = ports(appel);
    const r = await lancerContenu(besoin, p);
    expect(requetes).toHaveLength(2);
    expect(r).toMatchObject({ issue: "abandonne", code: "autre", etatAtteint: "brief" });
    if (r.issue === "abandonne") expect(r.raison).toMatch(/Brief (illisible|inutilisable)/);
    expect(collecterFaits).not.toHaveBeenCalled();
    const ligne = refus.find((x) => x.role === "strateg");
    expect(ligne).toBeDefined();
    expect(ligne?.preuve ?? "").toContain("max_tokens"); // l'arrêt « coupé » est au diagnostic
  });

  it("(3c) texte sans aucune accolade (prose) : aucune relance payée, abandon motivé après UN appel", async () => {
    const { appel, requetes } = fauxModele(["Je ne peux pas répondre dans ce format."]);
    const { p } = ports(appel);
    const r = await lancerContenu(besoin, p);
    expect(requetes).toHaveLength(1);
    expect(r).toMatchObject({ issue: "abandonne", etatAtteint: "brief" });
  });

  it("aucun cas n'appelle un vrai modèle : le seul appel est le faux, et le coût reste sous le plafond du rôle", async () => {
    for (const reponses of [[reponseRefusee()], [briefValide({ lecteur: { profil: "pme" } })]]) {
      const { appel, requetes } = fauxModele(reponses);
      const { p } = ports(appel);
      const r = await lancerContenu(besoin, p);
      expect(requetes.length).toBeLessThanOrEqual(2);
      if (r.issue === "abandonne") expect(r.coutUsd).toBeLessThanOrEqual(0.2 + 1e-9);
    }
  });
});
