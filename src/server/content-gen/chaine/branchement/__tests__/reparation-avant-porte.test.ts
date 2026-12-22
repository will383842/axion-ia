/**
 * C40 : la forme est réparée AVANT la porte de la chaîne. Faux modèle + VRAIE porte qualité, ports en
 * mémoire, zéro appel payant. Le texte jugé par la porte est le texte déposé.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("../../roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("../../roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("../../roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
vi.mock("../../roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("../../roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import { lancerContenu, type Besoin, type PortsChaine } from "../../orchestrateur";
import { strategeBrief } from "../../roles/strateg-brief";
import { collecterFaits } from "../../roles/collecteur-faits";
import { redigerArticle } from "../../roles/redacteur";
import { critiquerArticle } from "../../roles/expert-critique";
import { verifierFaits } from "../../roles/verificateur-faits";
import { editerForme } from "../../roles/editeur-forme";
import { evaluerPorte } from "../../../porte-qualite/porte";
import { reparerFormeAvantPorte } from "../reparation-forme";
import { contenuPorteDepuisEntree, sortiePorteDepuisVerdict } from "../porte-adaptateur";
import {
  contexteValide,
  corpsValide,
  REPONSE_DIRECTE,
} from "../../../porte-qualite/__tests__/fixtures";
import { PLAN_COMPLET } from "../../../plan-365/plan-complet";

const C492 = PLAN_COMPLET.find((s) => s.id === "C492")!;
const MAINTENANT = new Date("2026-11-27T10:00:00Z");

// Corps de la page : les mêmes pièces que la porte juge valides, sans le H1 ni la réponse directe
// (l'orchestrateur les assemble lui-même).
const bodyHtml = corpsValide()
  .replace(/<h1>.*<\/h1>\n/, "")
  .replace(`<p>${REPONSE_DIRECTE}</p>\n`, "");
const article = {
  directAnswer: REPONSE_DIRECTE,
  bodyHtml,
  faq: [],
  h1DansSortieBrute: false,
};
const structure = {
  h1: C492.question,
  metaTitre: C492.metaTitre,
  lecteur: { profil: "pme", metier: "dirigeant" },
  faitsACollecter: [],
  planHn: [{ type: "informatif", intitule: "Question 1 du dirigeant ?" }],
  gabaritCible: "guide",
};
// Pas de titre imposé : seul le metaTitre du brief (ici trop long) existe.
const besoin = {
  contenuId: "c492",
  sujetSensible: false,
  strateg: { contextePlan: {} },
} as unknown as Besoin;

/** La vraie porte, branchée comme le fait la chaîne, avec un contexte en mémoire. */
const appelerPorteReelle: PortsChaine["appelerPorte"] = async (entree) => {
  const contenu = contenuPorteDepuisEntree(entree, "blog_article", MAINTENANT);
  if (contenu === null) return { etat: "erreur", message: "contenu inexploitable" };
  return { etat: "ok", sortie: sortiePorteDepuisVerdict(evaluerPorte(contenu, contexteValide())) };
};

function ports(reparer: boolean) {
  const jugees: Array<{ corps: string; metaTitreBrief?: string; metaDescription: string }> = [];
  const journal: string[] = [];
  const refus: Array<{ role: string; code: string; raison: string }> = [];
  const deposes: unknown[] = [];
  const p: PortsChaine = {
    appel: vi.fn(),
    maintenant: () => MAINTENANT,
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    ...(reparer ? { reparerAvantPorte: (e) => reparerFormeAvantPorte(e, "blog_article") } : {}),
    appelerPorte: async (entree) => {
      jugees.push({
        corps: entree.corps,
        ...(entree.metaTitreBrief ? { metaTitreBrief: entree.metaTitreBrief } : {}),
        metaDescription: entree.metaDescription,
      });
      return appelerPorteReelle(entree);
    },
    enregistrerRefus: async (l) =>
      void refus.push({ role: l.role, code: l.code, raison: l.raison }),
    journaliser: async (e) => void journal.push(`${e.etat}:${e.detail ?? ""}`),
    deposerEnRelecture: async (c) => void deposes.push(c),
  };
  return { p, refus, deposes, jugees, journal };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"]) {
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  }
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief: { motCle: C492.motCle, intention: "decision" },
    structure,
    relectureHumaineObligatoire: false,
  } as never);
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
});
afterEach(() => vi.unstubAllEnvs());

/** Article : metaTitre trop long, réponse directe absente (le paragraphe existe, en tête du corps). */
const article_a_reparer = {
  ...article,
  directAnswer: "",
  bodyHtml: `<p>${REPONSE_DIRECTE}</p>\n${bodyHtml}`,
};
const MetaTitreLong = `${C492.metaTitre} : le guide complet pour décider sans vous tromper cette année`;

function monterArticleAReparer() {
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief: { motCle: C492.motCle, intention: "decision" },
    structure: {
      ...structure,
      h1: "Budget IA : chiffrer coûts et gains de la PME",
      metaTitre: MetaTitreLong,
    },
    relectureHumaineObligatoire: false,
  } as never);
  for (const f of [redigerArticle, editerForme]) {
    vi.mocked(f).mockResolvedValue({
      verdict: f === redigerArticle ? "redige" : "inchange",
      article: article_a_reparer,
      problemes: [],
      motifRejet: null,
      renvoiR4: [],
      problemesResiduels: [],
      avertissements: [],
    } as never);
  }
}

describe("C40 : réparation de forme avant la porte de la chaîne", () => {
  it("metaTitle trop long + réponse directe absente : accepté après réparation, texte final = texte jugé", async () => {
    monterArticleAReparer();
    const { p, refus, deposes, jugees, journal } = ports(true);
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(refus).toEqual([]);
    expect(journal.some((j) => j.includes("forme réparée avant la porte"))).toBe(true);
    const depose = deposes[0] as {
      metaDescription: string;
      article: { directAnswer: string; bodyHtml: string };
    };
    expect(depose.metaDescription).toBe(jugees[0]!.metaDescription);
    expect(depose.metaDescription).not.toBe("");
    expect(depose.article.directAnswer).toBe(REPONSE_DIRECTE);
    // Aucun mot ajouté : le texte déposé est celui qui a été jugé.
    expect(jugees).toHaveLength(1);
    expect(jugees[0]!.corps.startsWith(`<p>${depose.article.directAnswer}</p>`)).toBe(true);
    expect(jugees[0]!.corps).toContain(depose.article.bodyHtml);
  });

  it("sans l'appel à reparerForme, les défauts de forme restent en avertissements (C44 : déposé, plus refusé)", async () => {
    monterArticleAReparer();
    const { p, deposes } = ports(false);
    const r = await lancerContenu(besoin, p);
    expect(deposes).toHaveLength(1);
    expect(r.issue === "a_relire" && r.contenu.correctionsARelire).toBeDefined();
    expect(r.issue === "a_relire" && r.contenu.correctionsARelire).not.toEqual([]);
  });

  it("erreur de la réparation : article inchangé, étape notée, rien n'est perdu", async () => {
    const { p, journal } = ports(false);
    const r = await lancerContenu(besoin, {
      ...p,
      reparerAvantPorte: () => {
        throw new Error("boum");
      },
    });
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(journal.some((j) => j.includes("réparation de forme ignorée"))).toBe(true);
  });
});
