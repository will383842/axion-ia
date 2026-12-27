/**
 * Lot porte, de bout en bout : faux modèle (rôles simulés) + VRAIE porte qualité + ports en mémoire.
 * Zéro appel payant, zéro base. Un article conforme n'est plus abandonné par la porte.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("./roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
vi.mock("./roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import { lancerContenu, type Besoin, type PortsChaine } from "./orchestrateur";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import { evaluerPorte } from "../porte-qualite/porte";
import { contenuPorteDepuisEntree, sortiePorteDepuisVerdict } from "./branchement/porte-adaptateur";
import { contexteValide, corpsValide, REPONSE_DIRECTE } from "../porte-qualite/__tests__/fixtures";
import { PLAN_COMPLET } from "../plan-365/plan-complet";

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
const besoin = {
  contenuId: "c492",
  sujetSensible: false,
  strateg: { contextePlan: { metaTitreImpose: C492.metaTitre } },
} as unknown as Besoin;

/** La vraie porte, branchée comme le fait la chaîne, avec un contexte en mémoire. */
const appelerPorteReelle: PortsChaine["appelerPorte"] = async (entree) => {
  const contenu = contenuPorteDepuisEntree(entree, "blog_article", MAINTENANT);
  if (contenu === null) return { etat: "erreur", message: "contenu inexploitable" };
  return { etat: "ok", sortie: sortiePorteDepuisVerdict(evaluerPorte(contenu, contexteValide())) };
};

function ports(porte: PortsChaine["appelerPorte"] = appelerPorteReelle) {
  const refus: Array<{ role: string; code: string }> = [];
  const deposes: unknown[] = [];
  const p: PortsChaine = {
    appel: vi.fn(),
    maintenant: () => MAINTENANT,
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte: porte,
    enregistrerRefus: async (l) => void refus.push({ role: l.role, code: l.code }),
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

describe("lot porte : un bon article n'est plus abandonné", () => {
  it("titre C492 conforme, vraie porte : a_relire (pas abandon), point clé transmis", async () => {
    const { p, refus, deposes } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(refus).toEqual([]);
    expect(deposes).toHaveLength(1);
  });

  const longueurHors = {
    section: "global" as const,
    probleme: "longueur_hors_fourchette",
    attendu: "Entre 400 et 1200 mots (actuel : 1201)",
  };

  it("C37b/C44 : longueur hors fourchette = défaut de forme : aucune réécriture payante, avertissement, jamais un abandon", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [longueurHors],
    } as never);
    // La réécriture ciblée règle la longueur.
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p, refus } = ports();
    const r = await lancerContenu(besoin, p);
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(r.issue).toBe("a_relire");
    expect(refus).toEqual([]);
  });

  it("C37b : longueur toujours hors fourchette au plafond de réécritures : a_relire avec correctionsARelire, jamais abandon", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [longueurHors],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [longueurHors],
    } as never);
    const { p, refus } = ports();
    const r = await lancerContenu(besoin, p);
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(r.issue === "a_relire" && r.contenu.correctionsARelire).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ section: "global", probleme: "longueur_hors_fourchette" }),
      ]),
    );
    expect(refus).toEqual([]);
  });

  it("C37b : appel à l'action multiple = réécrivable ; au plafond : a_relire, jamais abandon", async () => {
    const cta = {
      section: "global" as const,
      probleme: "regle_de_marque",
      attendu: "Retirer : cta_multiple (un seul appel à l'action dans tout le contenu)",
    };
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [cta],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [cta],
    } as never);
    const { p, refus } = ports();
    const r = await lancerContenu(besoin, p);
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(r.issue === "a_relire" && r.contenu.correctionsARelire).toEqual(
      expect.arrayContaining([expect.objectContaining({ probleme: "regle_de_marque" })]),
    );
    expect(refus).toEqual([]);
  });

  it("C37c : longueur puis réécriture illisible = a_relire avec l'article d'avant, jamais abandon", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [longueurHors],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "illisible",
      raison: "Réécriture illisible (tronquée)",
    } as never);
    const { p, refus } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(r.issue === "a_relire" && r.contenu.correctionsARelire).toEqual(
      expect.arrayContaining([expect.objectContaining({ probleme: "longueur_hors_fourchette" })]),
    );
    expect(r.issue === "a_relire" && r.contenu.article.bodyHtml).toBe(bodyHtml);
    expect(refus).toEqual([]);
  });

  it("C37c/C44 : longueur seule : pas de réécriture, donc aucun chiffre ajouté ; l'article d'avant est déposé", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [longueurHors],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: { ...article, bodyHtml: "<h2>Autre</h2><p>Gagnez 87 % de temps.</p>" },
      problemes: [{ section: 0, probleme: "chiffre_sans_source", attendu: "Retirer" }],
    } as never);
    const { p, refus } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(r.issue === "a_relire" && r.contenu.article.bodyHtml).not.toContain("87 %");
    expect(r.issue === "a_relire" && r.contenu.correctionsARelire).toEqual(
      expect.arrayContaining([expect.objectContaining({ probleme: "longueur_hors_fourchette" })]),
    );
    expect(refus).toEqual([]);
  });

  it("C37c : défaut grave d'origine et réécriture illisible : jet gardé, à relire", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [
        longueurHors,
        { section: 0, probleme: "chiffre_sans_source", attendu: "Retirer" },
      ],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "illisible",
      raison: "Réécriture illisible",
    } as never);
    const { p } = ports();
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    // C37d : seul le défaut grave est envoyé en réécriture ; la longueur n'y est pas.
    const envoyees = vi.mocked(reecrireSections).mock.calls[0]![2];
    expect(envoyees.map((c) => c.probleme)).toEqual(["chiffre_sans_source"]);
  });

  it("C37d : chiffre_sans_source + longueur : seule la section fautive est réécrite, la longueur part en a_relire", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [
        longueurHors,
        { section: 0, probleme: "chiffre_sans_source", attendu: "Retirer" },
      ],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p, refus } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(vi.mocked(reecrireSections).mock.calls[0]![2].map((c) => c.probleme)).toEqual([
      "chiffre_sans_source",
    ]);
    expect(r.issue === "a_relire" && r.contenu.correctionsARelire).toEqual(
      expect.arrayContaining([expect.objectContaining({ probleme: "longueur_hors_fourchette" })]),
    );
    // C48 : le renvoi en réécriture laisse une ligne de refus (tentative 1), jamais un abandon.
    expect(refus).toEqual([expect.objectContaining({ role: "redacteur", code: "autre" })]);
  });

  it("C37d : collision de clé section:probleme (cta non grave avant, règle grave après) : défaut grave nouveau détecté, article d'avant gardé", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [
        {
          section: 0,
          probleme: "regle_de_marque",
          attendu: "Retirer : cta_multiple (un seul appel à l'action)",
        },
      ],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: { ...article, bodyHtml: "<h2>Autre</h2><p>Prix barré.</p>" },
      problemes: [{ section: 0, probleme: "regle_de_marque", attendu: "Retirer : prix_barre" }],
    } as never);
    const { p, refus } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(r.issue === "a_relire" && r.contenu.article.bodyHtml).toBe(bodyHtml);
    expect(refus).toEqual([]);
  });

  it("C37b : une règle de marque GRAVE (autre que cta_multiple) reste un doute, relecture obligatoire", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [
        { section: "global", probleme: "regle_de_marque", attendu: "Retirer : prix_barre" },
      ],
    } as never);
    const { p } = ports();
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });

  it("défaut GRAVE du rédacteur (HTML interdit) dans l'intro : à relire, jamais publiable seul", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [{ section: "global", probleme: "html_interdit", attendu: "x" }],
    } as never);
    const { p } = ports();
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });

  it("chiffre non sourcé relevé par le vérificateur : une réécriture puis relecture obligatoire", async () => {
    vi.mocked(verifierFaits).mockResolvedValue({
      verdict: "a_corriger",
      tableau: [],
      corrections: [{ section: 0, probleme: "chiffre_sans_source", attendu: "Retirer" }],
      liensMorts: [],
      codeRefus: null,
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p } = ports();
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });

  it("texte payé déposé malgré le verdict de l'expert", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "abandonner",
      notes: {},
      codeRefus: "fait_non_source",
      corrections: [],
    } as never);
    const { p } = ports();
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire", contenu: { relectureObligatoire: true } });
    expect(r.issue === "a_relire" && r.contenu.article.bodyHtml).toBe(article.bodyHtml);
  });
});
