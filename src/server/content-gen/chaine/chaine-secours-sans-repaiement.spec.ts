/**
 * C44 assoupli, publication et coût : la raison du doute arrive sur la fiche, aucune relance ne
 * repaie un texte déposé, un refus qui ne s'écrit pas ne coûte rien, la réparation ne laisse pas de
 * texte bancal, une critique ou une édition illisible se relit. Rôles simulés, aucun modèle.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", async (o) => ({
  ...(await o<object>()),
  strategeBrief: vi.fn(),
}));
vi.mock("./roles/collecteur-faits", async (o) => ({
  ...(await o<object>()),
  collecterFaits: vi.fn(),
}));
vi.mock("./roles/redacteur", async (o) => ({
  ...(await o<object>()),
  redigerArticle: vi.fn(),
  reecrireSections: vi.fn(),
}));
vi.mock("./roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
vi.mock("./roles/verificateur-faits", async (o) => ({
  ...(await o<object>()),
  verifierFaits: vi.fn(),
}));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  lancerRelecture,
  type ArticleDepose,
  type Besoin,
  type ContenuARelire,
  type PortsChaine,
} from "./orchestrateur";
import { sortieDepuisContenu } from "./branchement/adaptateurs";
import { depotSecoursDepuisJson } from "./branchement/ports-io";
import { reparerDefautsDuVerificateur } from "./reparation-fond";
import type { SujetPlan365 } from "../plan-365/types";
import type { EntreeRedaction } from "./roles/redacteur";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import type { ResultatAppelPorte, ResultatCritere, SortiePorte } from "./contrat-porte";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import { PlafondAtteintError } from "./roles/commun";

const long = `<p>${"Un conseil simple à suivre pas à pas. ".repeat(40)}</p>`;
const article = {
  directAnswer: "Une réponse courte et simple.",
  bodyHtml: `<h2>Ranger ses dossiers</h2>${long}<p>Une dernière phrase claire.</p>`,
  faq: [],
  h1DansSortieBrute: false,
};
const structure = {
  h1: "Comment ranger ses dossiers ?",
  lecteur: { profil: "pme", metier: "services" },
  faitsACollecter: ["q"],
  planHn: [{ type: "reponse", intitule: "Ranger ses dossiers" }],
  gabaritCible: "guide",
  liensInternes: [],
  fourchetteMots: { min: 1, max: 5000 },
  faqPrevue: [],
};
const besoin = {
  contenuId: "c1",
  sujetSensible: false,
  strateg: { besoin: {} },
} as unknown as Besoin;

function sortie(note = 90, echecs: ResultatCritere[] = []): SortiePorte {
  const ids = new Set(echecs.map((e) => e.id));
  return {
    versionPorte: "v1",
    verdict: echecs.length > 0 ? "a_corriger" : "publiable",
    note,
    criteres: [
      ...echecs,
      ...CRITERES_BLOQUANTS.filter((b) => !ids.has(b)).map(
        (id) => ({ id, etat: "ok", preuve: "", raison: "" }) as ResultatCritere,
      ),
    ],
  };
}
const porteOk: ResultatAppelPorte = { etat: "ok", sortie: sortie() };

function montage(porte: ResultatAppelPorte = porteOk) {
  const deposes: ContenuARelire[] = [];
  const appelerPorte = vi.fn(async () => porte);
  const p: PortsChaine = {
    appel: vi.fn(),
    maintenant: () => new Date("2026-12-26T10:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte,
    enregistrerRefus: async () => undefined,
    journaliser: async () => undefined,
    deposerEnRelecture: async (c) => void deposes.push(c),
  };
  return { p, deposes, appelerPorte };
}

const verifOk = {
  verdict: "verifie",
  tableau: [],
  corrections: [],
  liensMorts: [],
  codeRefus: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"]) {
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  }
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief: { motCle: "ranger", intention: "information", questions: [] },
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
  vi.mocked(reecrireSections).mockResolvedValue({
    verdict: "redige",
    article,
    problemes: [],
  } as never);
  vi.mocked(critiquerArticle).mockResolvedValue({
    verdict: "ok",
    notes: {},
    corrections: [],
    codeRefus: null,
  } as never);
  vi.mocked(verifierFaits).mockResolvedValue(verifOk as never);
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

const depot = (reecritureAutorisee = true): ArticleDepose => ({
  contenuId: "d1",
  titre: structure.h1,
  article,
  sourcesDeclarees: [],
  structure: structure as never,
  sujetSensible: false,
  reecritureAutorisee,
});
const lancer = (voie: "redaction" | "depot", p: PortsChaine) =>
  voie === "redaction" ? lancerContenu(besoin, p) : lancerRelecture(depot(), p);
const VOIES = ["redaction", "depot"] as const;

const sujet: SujetPlan365 = {
  n: 4,
  jourCible: "2026-12-04",
  id: "E04",
  question: structure.h1,
  motCle: "ranger ses dossiers",
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: "comptabilite_finance",
  activiteSlug: "implementation",
  titreDate: false,
  angle: "Un angle.",
  longueurCible: 1500,
  liensInternes: [],
  sourcesOfficielles: [],
};
const fiche = (c: ContenuARelire) => sortieDepuisContenu(c, sujet).chaine;
const points = (c: ContenuARelire) =>
  (fiche(c) as unknown as { corrections: Array<{ probleme: string; attendu?: string }> })
    .corrections;

const illisible = { verdict: "illisible", raison: "JSON cassé" };

/** Mémoire de reprise, comme `ports-io` : JSON, donc rien ne passe par référence. */
function avecMemoire(m: ReturnType<typeof montage>) {
  const ordre: string[] = [];
  let brief: unknown = null;
  let reprise: unknown = null;
  let secours: string | null = null;
  const fait = {
    enonce: "Un fait.",
    url: "https://www.insee.fr/a",
    extrait: "Un fait.",
    datePublication: "2026-01-01",
  };
  const p: PortsChaine = {
    ...m.p,
    memoriserBrief: async (_i, b) => void (brief = b),
    relireBrief: async () => brief as never,
    relireFaits: async () => (brief === null ? null : ([fait] as never)),
    memoriserArticle: async (_i, a, reecritures, avis, autreMotif) => {
      ordre.push("memoire");
      reprise = JSON.parse(
        JSON.stringify({ article: a, reecritures, avis: avis ?? [], autreMotif }),
      );
    },
    relireReprise: async () => reprise as never,
    memoriserDepotSecours: async (_i, c) => {
      ordre.push("secours");
      secours = JSON.stringify({ depotSecours: { version: 1, contenu: c } });
    },
    relireDepotSecours: async () =>
      secours === null ? null : depotSecoursDepuisJson(JSON.parse(secours)),
  };
  return { p, ordre };
}

const appelsPayants = (m: ReturnType<typeof montage>) =>
  [
    strategeBrief,
    collecterFaits,
    redigerArticle,
    reecrireSections,
    critiquerArticle,
    verifierFaits,
    editerForme,
    m.appelerPorte,
  ].reduce((n, f) => n + vi.mocked(f as never as () => void).mock.calls.length, 0);

describe("1. la raison du doute arrive sur la fiche (champ attendu)", () => {
  it("faits non vérifiés : la raison est écrite", async () => {
    vi.mocked(verifierFaits).mockResolvedValue(illisible as never);
    const m = montage();
    await lancerContenu(besoin, m.p);
    const p = points(m.deposes[0]!).find((x) => x.probleme === "fait_non_source")!;
    expect(p.attendu).toBe("Faits non vérifiés : JSON cassé");
  });

  it("verdict d'un texte précédent : la mention est écrite", async () => {
    const echec: ResultatCritere = {
      id: "B02",
      etat: "echec",
      preuve: "",
      raison: "chiffre sans source",
      section: "0",
    };
    const m = montage({ etat: "erreur", message: "injoignable" });
    m.appelerPorte.mockResolvedValueOnce({ etat: "ok", sortie: sortie(78, [echec]) });
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: { ...article, directAnswer: "Une autre réponse." },
      problemes: [],
    } as never);
    vi.mocked(editerForme).mockImplementation(
      async (e) =>
        ({
          verdict: "inchange",
          article: e.article,
          motifRejet: null,
          renvoiR4: [],
          problemesResiduels: [],
          avertissements: [],
        }) as never,
    );
    await lancerContenu(besoin, m.p);
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    const p = points(m.deposes[0]!).find((x) => x.probleme.startsWith("B02"))!;
    expect(p.attendu).toMatch(/^Sur la version précédente du texte : /);
  });
});

describe("2. une relance après un dépôt de secours ne paie rien", () => {
  it.each(VOIES)("%s : même texte, mêmes doutes, zéro appel", async (voie) => {
    vi.mocked(critiquerArticle).mockRejectedValue(
      new PlafondAtteintError("Plafond atteint", "expert"),
    );
    const m = montage();
    const deposer = vi
      .fn<PortsChaine["deposerEnRelecture"]>()
      .mockRejectedValueOnce(new Error("base coupée"))
      .mockImplementation(async (c) => void m.deposes.push(c));
    const { p } = avecMemoire(m);
    const ports: PortsChaine = { ...p, deposerEnRelecture: deposer };
    await expect(lancer(voie, ports)).rejects.toThrow("port d'écriture");
    const avant = appelsPayants(m);
    expect(avant).toBeGreaterThan(0);
    const r = await lancer(voie, ports);
    expect(appelsPayants(m)).toBe(avant);
    expect(r.issue).toBe("a_relire");
    expect(m.deposes[0]).toEqual(JSON.parse(JSON.stringify(deposer.mock.calls[0]![0])));
  });

  it("une mémoire abîmée est ignorée", () => {
    expect(depotSecoursDepuisJson({ depotSecours: { version: 1, contenu: {} } })).toBeNull();
    expect(depotSecoursDepuisJson({ reprise: {} })).toBeNull();
  });
});

describe("3. une ligne de refus qui ne s'écrit pas ne fait rien perdre", () => {
  const cas = {
    "verdict sévère": () =>
      vi.mocked(critiquerArticle).mockResolvedValue({
        verdict: "abandonner",
        codeRefus: "doctrine",
        notes: { q3: 5 },
        corrections: [],
      } as never),
    "vérificateur illisible": () => vi.mocked(verifierFaits).mockResolvedValue(illisible as never),
    "défaut de fond sans correction": () =>
      vi.mocked(verifierFaits).mockResolvedValue({
        ...verifOk,
        verdict: "a_corriger",
        codeRefus: "fait_non_source",
      } as never),
    "correction non réécrivable": () =>
      vi.mocked(verifierFaits).mockResolvedValue({
        ...verifOk,
        verdict: "a_corriger",
        corrections: [{ section: "global", probleme: "fait_non_source", attendu: "Retirer" }],
      } as never),
    "réécriture en échec": () => {
      vi.mocked(verifierFaits).mockResolvedValue({
        ...verifOk,
        verdict: "a_corriger",
        corrections: [{ section: 0, probleme: "fait_non_source", attendu: "Retirer" }],
      } as never);
      vi.mocked(reecrireSections).mockResolvedValue({
        verdict: "illisible",
        raison: "réécriture illisible",
      } as never);
    },
    "dépôt de secours": () =>
      vi.mocked(critiquerArticle).mockRejectedValue(new Error("rôle en panne")),
  };

  for (const voie of VOIES) {
    it.each(Object.entries(cas))(`${voie}, %s`, async (_n, preparer) => {
      preparer();
      const m = montage();
      const { p, ordre } = avecMemoire(m);
      const refus = vi.fn(async () => {
        ordre.push("refus");
        throw new Error("table des refus coupée");
      });
      const r = await lancer(voie, { ...p, enregistrerRefus: refus });
      expect(refus).toHaveBeenCalled();
      expect(r.issue).toBe("a_relire");
      expect(m.deposes).toHaveLength(1);
      expect(vi.mocked(redigerArticle).mock.calls.length).toBeLessThanOrEqual(1);
      // Voie rédaction : le texte est mémorisé avant le refus de l'issue (le dernier écrit).
      if (voie === "redaction") {
        expect(ordre.indexOf("memoire")).toBeGreaterThanOrEqual(0);
        expect(ordre.indexOf("memoire")).toBeLessThan(ordre.lastIndexOf("refus"));
      }
    });
  }

  it("arrêt du worker juste après le refus : la reprise dépose sans repayer, avec le doute", async () => {
    vi.mocked(verifierFaits).mockResolvedValue(illisible as never);
    const m = montage();
    const { p } = avecMemoire(m);
    const arret = Object.assign(new Error("arrêt"), { name: "JobAnnuleError" });
    await expect(
      lancerContenu(besoin, { ...p, enregistrerRefus: async () => Promise.reject(arret) }),
    ).rejects.toThrow();
    await lancerContenu(besoin, p);
    expect(redigerArticle).toHaveBeenCalledTimes(1);
    expect(verifierFaits).toHaveBeenCalledTimes(1);
    expect(m.deposes[0]!.correctionsARelire!.map((c) => c.probleme)).toContain(
      "controles_non_termines",
    );
    expect(m.deposes[0]!.relectureObligatoire).toBe(true);
  });
});

const remplissage =
  "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher et répond plus vite à ses clients. "
    .repeat(8)
    .trim();
const FAUX = "La loi impose trois obligations aux entreprises.";

describe("4. la réparation ne laisse pas un texte bancal", () => {
  const e = {
    brief: { motCle: "ranger", intention: "information", questions: [] },
    structure,
    faits: [],
    maintenant: new Date("2026-12-26T00:00:00Z"),
  } as unknown as EntreeRedaction;
  const reparer = (extrait: string) =>
    reparerDefautsDuVerificateur(
      e,
      {
        ...article,
        bodyHtml: `<h2>Ranger ses dossiers</h2><p>${remplissage}</p><p>${remplissage}</p>${extrait}`,
      },
      [
        {
          section: 0,
          probleme: "affirmation non confirmée",
          attendu: "Retirer",
          verification: { motif: "jugement_modele", affirmation: FAUX },
        },
      ],
    );

  it.each(["ul", "ol"])("suivie d'une liste <%s> : la phrase reste et est signalée", (t) => {
    const r = reparer(`<p>Une suite simple. ${FAUX}</p>\n<${t}><li>Trier.</li></${t}>`);
    expect(r.gardes).toEqual([
      expect.objectContaining({ phrase: FAUX, motif: "la phrase annonce une liste" }),
    ]);
    if (r.ok) expect(r.article.bodyHtml).toContain(FAUX);
  });

  it.each([
    "Il la contrôle ensuite sur place.",
    "Elle le vérifie ensuite sur place.",
    "Ils le vérifient ensuite sur place.",
    "Elles le vérifient ensuite sur place.",
    "Mais ce gain reste fragile dans la durée.",
  ])("la reprise part avec la phrase retirée : %s", (suite) => {
    const r = reparer(`<p>${FAUX} ${suite} ${remplissage}</p>`);
    if (!r.ok) throw new Error(r.raison);
    expect(r.article.bodyHtml).not.toContain(suite);
    expect(r.article.bodyHtml).not.toContain(FAUX);
  });

  it.each(["Il faut ranger chaque semaine.", "Il y a une méthode simple."])(
    "tournure impersonnelle gardée : %s",
    (suite) => {
      const r = reparer(`<p>${FAUX} ${suite}</p>`);
      if (!r.ok) throw new Error(r.raison);
      expect(r.article.bodyHtml).toContain(suite);
    },
  );

  it("une phrase retirée est écrite sur la fiche, et reste après une reprise", () => {
    const c = {
      contenuId: "c1",
      titre: structure.h1,
      metaDescription: "m",
      article,
      faits: [],
      note: 0,
      versionPorte: "v1",
      reecrituresFaites: 0,
      coutUsd: 0,
      relectureObligatoire: true,
      correctionsARelire: [
        {
          section: 0,
          probleme: "phrase_retiree",
          attendu: "phrase retirée : « x »",
          demandeePar: "verificateur",
        },
      ],
    } as ContenuARelire;
    expect(points(c)).toEqual([
      expect.objectContaining({ probleme: "phrase_retiree", attendu: "phrase retirée : « x »" }),
    ]);
  });
});

describe("5. une critique ou une édition illisible est un doute", () => {
  it.each(VOIES)("%s : critique illisible", async (voie) => {
    vi.mocked(critiquerArticle).mockResolvedValue(illisible as never);
    const m = montage();
    await lancer(voie, m.p);
    const c = m.deposes[0]!;
    expect(c.relectureObligatoire).toBe(true);
    expect(c.correctionsARelire).toContainEqual(
      expect.objectContaining({ probleme: "critique_illisible", nature: "doute" }),
    );
  });

  it.each(VOIES)("%s : édition illisible", async (voie) => {
    vi.mocked(editerForme).mockResolvedValue(illisible as never);
    const m = montage();
    await lancer(voie, m.p);
    const c = m.deposes[0]!;
    expect(c.relectureObligatoire).toBe(true);
    expect(c.correctionsARelire).toContainEqual(
      expect.objectContaining({ probleme: "edition_illisible", nature: "doute" }),
    );
  });
});
