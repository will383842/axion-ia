/**
 * Dernière vérification ciblée : correspondance des lignes groupées, avis « à nuancer » confiés à
 * l'éditeur, puis contrôle des seules phrases qu'il a touchées. Vérificateur et vérification ciblée
 * sont les VRAIS ; les autres rôles sont simulés. Textes inventés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", async (original) => ({
  ...(await original<object>()),
  strategeBrief: vi.fn(),
}));
vi.mock("./roles/collecteur-faits", async (original) => ({
  ...(await original<object>()),
  collecterFaits: vi.fn(),
}));
vi.mock("./roles/redacteur", async (original) => ({
  ...(await original<object>()),
  redigerArticle: vi.fn(),
  reecrireSections: vi.fn(),
}));
vi.mock("./roles/expert-critique", async (original) => ({
  ...(await original<object>()),
  critiquerArticle: vi.fn(),
}));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  type Besoin,
  type EvenementJournal,
  type PortsChaine,
} from "./orchestrateur";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import type { ResultatCritere, ResultatAppelPorte, SortiePorte } from "./contrat-porte";
import { CompteurCout, PLAFOND_COUT_ARTICLE_USD, type AppelModele } from "./roles/commun";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits, type FaitSource } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { editerForme } from "./roles/editeur-forme";
import { verifierFaits, type EntreeVerification } from "./roles/verificateur-faits";
import { peutEtreSansFait, verifierPhrasesCiblees } from "./roles/verification-ciblee";

const URL_SOURCE = "https://www.cnr.fr/fr/carburant";
const EXTRAIT =
  "Si le contrat ne fixe pas la part du carburant dans le prix, la loi renvoie aux références du CNR";
const fait = {
  enonce: "La loi renvoie aux références du CNR à défaut de clause.",
  extrait: EXTRAIT,
  url: URL_SOURCE,
  editeur: "CNR",
  datePublication: "2026-03-10",
  confiance: "haute",
} as unknown as FaitSource;

const FAUSSE = "Les articles L3222-1 et L3222-2 s'appliquent même sans clause écrite.";
const JUSTE =
  "Si le contrat ne fixe pas la part du carburant dans le prix, les articles L3222-1 et L3222-2 renvoient aux références du CNR.";
/** Assez long pour ne pas être un « texte incomplet » ; ni chiffre ni nature sensible. */
const REMPLISSAGE = "Relisez chaque ligne avant de répondre. ".repeat(50).trim();
const art = (phrase: string, suite = "") => ({
  directAnswer: "Une réponse courte et simple.",
  bodyHtml: `<h2>Le carburant dans le prix</h2><p>${phrase}${suite}</p><p>${REMPLISSAGE}</p>`,
  faq: [],
  h1DansSortieBrute: false,
});

/** ── E1 : lignes groupées ─────────────────────────────────────────────────────────────────── */
describe("E1 : une ligne groupée couvre chacune de ses phrases entières", () => {
  const P = [
    "La loi prévoit une clause de révision.",
    "Le décret fixe la part du carburant.",
    "L'ordonnance précise la date d'effet.",
    "Le règlement impose une mention au contrat.",
  ];
  const extrait = P.join(" ");
  const entree = (phrases: string[]): EntreeVerification => ({
    directAnswer: "Une réponse courte et simple.",
    bodyHtml: `<h2>Le prix</h2><p>${phrases.join(" ")}</p>`,
    faq: [],
    faits: [{ ...fait, extrait }],
    testerLien: async (url) => ({ statut: 200, urlFinale: url }),
  });
  const lancer = async (phrases: string[], lignes: unknown[]) => {
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({ affirmations: lignes }),
      coutUsd: 0.1,
      sources: [],
    });
    const r = await verifierFaits(entree(phrases), appel, new CompteurCout());
    if (r.verdict === "illisible") throw new Error(r.raison);
    return r;
  };
  const groupe = (o: Record<string, unknown> = {}) => ({
    affirmation: P.join(" "),
    section: 0,
    verdict: "confirme",
    sourceUrl: URL_SOURCE,
    extrait,
    ...o,
  });
  const nonExaminees = (r: Awaited<ReturnType<typeof lancer>>) =>
    r.tableau.filter((l) => l.motif === "non_examinee").map((l) => l.affirmation);

  it("quatre phrases en une ligne : aucune « non examinée »", async () => {
    expect(nonExaminees(await lancer(P, [groupe()]))).toEqual([]);
  });

  it("contre : phrase absente du groupe, toujours signalée", async () => {
    const autre = "La loi interdit toute clause orale.";
    expect(nonExaminees(await lancer([...P, autre], [groupe()]))).toEqual([autre]);
  });

  it("contre : nombre absent de l'extrait, toujours à retirer", async () => {
    const chiffree = "La loi fixe un seuil de 45 %.";
    const r = await lancer([...P, chiffree], [groupe({ affirmation: [...P, chiffree].join(" ") })]);
    expect(r.tableau.some((l) => l.verdict === "a_retirer")).toBe(true);
    expect(r.verdict).toBe("a_corriger");
  });

  it("contre : une ligne tolérée ne couvre qu'elle-même", async () => {
    const r = await lancer(P, [
      groupe({ verdict: "a_nuancer", sourceUrl: null, extrait: null, affirmation: P[0] }),
    ]);
    expect(nonExaminees(r)).toEqual(P.slice(1));
  });
});

/** ── E3 : le code juge la réponse du modèle ───────────────────────────────────────────────── */
describe("E3 : vérification ciblée", () => {
  const entree = (phrase: string) => ({ ...art(phrase), faits: [fait] });
  const repond =
    (lignes: unknown[]): AppelModele =>
    async () => ({ texte: JSON.stringify({ phrases: lignes }), coutUsd: 0.05, sources: [] });
  const juger = (phrase: string, ligne: Record<string, unknown> | null) =>
    verifierPhrasesCiblees(
      entree(phrase),
      [{ phrase, section: 0 }],
      repond(ligne === null ? [] : [{ phrase, ...ligne }]),
      new CompteurCout(),
    );
  const confirme = { verdict: "confirme", sourceUrl: URL_SOURCE, extrait: EXTRAIT };

  it("phrase corrigée puis confirmée par l'extrait du dossier : validée", async () => {
    expect(await juger(JUSTE, confirme)).toEqual({ validees: [JUSTE], doutes: [] });
  });

  it.each([
    ["adresse hors dossier", { ...confirme, sourceUrl: "https://inventee.fr/x" }],
    ["extrait introuvable", { ...confirme, extrait: "une phrase qui n'est nulle part ici" }],
    ["verdict douteuse", { verdict: "douteuse" }],
    ["phrase non rendue", null],
  ])("%s : doute", async (_nom, ligne) => {
    const r = await juger(JUSTE, ligne);
    expect(r.validees).toEqual([]);
    expect(r.doutes).toHaveLength(1);
    expect(r.doutes[0]!.verification?.affirmation).toBe(JUSTE);
  });

  it("confirmée mais chiffre absent de l'extrait : doute", async () => {
    const chiffree = "Le carburant pèse 45 % du prix.";
    expect((await juger(chiffree, confirme)).validees).toEqual([]);
  });

  it.each([
    "L'Opco prend en charge votre formation.",
    "Avec l'IA, votre chiffre d'affaires monte.",
    "Vos délais sont divisés par deux.",
    "La loi impose ce registre.",
    "Nous vérifions chaque contrat.",
  ])("contre : « sans_fait » n'est pas cru pour « %s »", async (phrase) => {
    expect(peutEtreSansFait(phrase)).toBe(false);
    const r = await juger(phrase, { verdict: "sans_fait" });
    expect(r.validees).toEqual([]);
    expect(r.doutes).toHaveLength(1);
  });

  it("une phrase de méthode, sans fait, est acceptée", async () => {
    const phrase = "Relisez le contrat avant de répondre.";
    expect(peutEtreSansFait(phrase)).toBe(true);
    expect((await juger(phrase, { verdict: "sans_fait" })).validees).toEqual([phrase]);
  });

  it("appel sans outil web, borné, avec le dossier et le paragraphe", async () => {
    let vu: Parameters<AppelModele>[0] | undefined;
    await verifierPhrasesCiblees(
      { ...art(JUSTE, " La suite du paragraphe."), faits: [fait] },
      [{ phrase: JUSTE, section: 0 }],
      async (req) => {
        vu = req;
        return { texte: JSON.stringify({ phrases: [] }), coutUsd: 0.01, sources: [] };
      },
      new CompteurCout(),
    );
    expect(vu).toMatchObject({ role: "verificateur", maxTokens: 3000 });
    expect(vu!.outils).toBeUndefined();
    expect(vu!.user).toContain(EXTRAIT);
    expect(vu!.user).toContain("La suite du paragraphe.");
  });
});

/** ── E4 : dans la chaîne ──────────────────────────────────────────────────────────────────── */
describe("E4 : après l'éditeur", () => {
  const besoin = { contenuId: "c1", strateg: {} } as unknown as Besoin;
  const sortie = (
    verdict: SortiePorte["verdict"],
    echecs: ResultatCritere[] = [],
  ): SortiePorte => ({
    versionPorte: "t",
    verdict,
    note: 90,
    criteres: [
      ...echecs,
      ...CRITERES_BLOQUANTS.filter((id) => !echecs.some((e) => e.id === id)).map(
        (id) => ({ id, etat: "ok", preuve: "", raison: "" }) as never,
      ),
    ],
  });
  const porteOk: ResultatAppelPorte = { etat: "ok", coutUsd: 0, sortie: sortie("publiable") };

  /** Appels de la vérification ciblée (les autres portent des outils web). */
  let cibles: number;
  let reponseCiblee: () => string;
  const editer = (bodyApres: ReturnType<typeof art>, avantRetour?: (c: CompteurCout) => void) =>
    vi.mocked(editerForme).mockImplementation((async (
      _e: unknown,
      _a: unknown,
      compteur: CompteurCout,
    ) => {
      avantRetour?.(compteur);
      return { verdict: "edite", article: bodyApres, renvoiR4: [], problemesResiduels: [] };
    }) as never);
  const confirmer = (phrase: string) => () =>
    JSON.stringify({
      phrases: [{ phrase, verdict: "confirme", sourceUrl: URL_SOURCE, extrait: EXTRAIT }],
    });
  const douter = () => JSON.stringify({ phrases: [] });

  function ports(porte: PortsChaine["appelerPorte"] = async () => porteOk) {
    const journal: EvenementJournal[] = [];
    const p: PortsChaine = {
      appel: async (req) => {
        if (req.outils !== undefined)
          return {
            texte: JSON.stringify({
              affirmations: [
                {
                  affirmation: FAUSSE,
                  section: 0,
                  verdict: "a_nuancer",
                  remarque: "La source ne dit pas cela.",
                  sourceUrl: URL_SOURCE,
                  extrait: EXTRAIT,
                },
              ],
            }),
            coutUsd: 0.1,
            sources: [],
          };
        cibles += 1;
        return { texte: reponseCiblee(), coutUsd: 0.05, sources: [] };
      },
      maintenant: () => new Date("2026-12-30T00:00:00Z"),
      urlSite: "https://axion-ia.com",
      urlCouvrante: () => null,
      pageProprietaire: () => null,
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
      appelerPorte: porte,
      enregistrerRefus: async () => undefined,
      journaliser: async (e) => void journal.push(e),
      deposerEnRelecture: async () => undefined,
    };
    return { p, journal };
  }
  const lancer = async (p: PortsChaine) => {
    const r = await lancerContenu(besoin, p);
    if (r.issue !== "a_relire") throw new Error(`issue ${JSON.stringify(r)}`);
    return r.contenu;
  };
  const avis = (c: Awaited<ReturnType<typeof lancer>>) =>
    (c.correctionsARelire ?? [])
      .filter((x) => /^(affirmation_a_nuancer|phrase_non_examinee) :/.test(x.probleme))
      .map((x) => x.verification?.affirmation);

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
    for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"])
      vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
    cibles = 0;
    reponseCiblee = confirmer(JUSTE);
    vi.mocked(strategeBrief).mockResolvedValue({
      verdict: "brief_pret",
      brief: { motCle: "carburant", intention: "information", questions: [] },
      structure: {
        h1: "Le carburant dans le prix",
        lecteur: { profil: "pme", metier: "transport" },
        faitsACollecter: [],
        planHn: [{ type: "reponse", intitule: "Le carburant dans le prix" }],
        gabaritCible: "guide",
        liensInternes: [],
        fourchetteMots: { min: 1, max: 3000 },
        faqPrevue: [],
        angleUnique: "a",
      },
      relectureHumaineObligatoire: false,
    } as never);
    vi.mocked(collecterFaits).mockResolvedValue({
      verdict: "dossier_complet",
      faits: [fait],
    } as never);
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article: art(FAUSSE),
      problemes: [],
    } as never);
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "ok",
      corrections: [],
      notes: { q3: 5 },
    } as never);
    editer(art(JUSTE));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("l'éditeur corrige, la vérification confirme : l'avis est levé", async () => {
    const c = await lancer(ports().p);
    expect(cibles).toBe(1);
    expect(avis(c)).toEqual([]);
    expect(c.relectureObligatoire).toBe(false);
  });

  it("l'éditeur reçoit la nuance, avec la remarque et l'extrait retrouvé", async () => {
    await lancer(ports().p);
    const e = vi.mocked(editerForme).mock.calls[0]![0];
    expect(e.nuances?.[0]?.verification).toMatchObject({
      affirmation: FAUSSE,
      nuance: { remarque: "La source ne dit pas cela.", extrait: EXTRAIT, sourceUrl: URL_SOURCE },
    });
  });

  it("l'éditeur ne corrige pas : réserve", async () => {
    editer(art(FAUSSE));
    reponseCiblee = douter;
    const c = await lancer(ports().p);
    expect(cibles).toBe(1);
    expect(avis(c)).toEqual([FAUSSE]);
    expect(c.relectureObligatoire).toBe(true);
  });

  it("l'éditeur ajoute une fausse loi : réserve", async () => {
    const loi = "La loi du 3 mars 2031 impose un registre du carburant.";
    editer(art(JUSTE, ` ${loi}`));
    const c = await lancer(ports().p);
    // La nuance et la loi ont la même place : la nuance n'est levée que si tout ce qui la remplace
    // est confirmé.
    expect(avis(c)).toEqual([FAUSSE, loi]);
    expect(c.relectureObligatoire).toBe(true);
  });

  it("nuance supprimée sans remplaçante : avis levé, aucun appel", async () => {
    editer(art("Relisez le contrat."));
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article: art(FAUSSE, " Relisez le contrat."),
      problemes: [],
    } as never);
    const c = await lancer(ports().p);
    expect(cibles).toBe(0);
    expect(avis(c)).toEqual([]);
  });

  it.each([
    [
      "rôle éteint",
      () => editer(art(JUSTE), () => vi.stubEnv("CONTENT_CHAINE_ROLE_VERIFICATEUR", "false")),
      0,
    ],
    [
      "plafond de l'article atteint",
      () => editer(art(JUSTE), (k) => k.ajouterExterne(PLAFOND_COUT_ARTICLE_USD)),
      0,
    ],
    ["réponse illisible", () => void (reponseCiblee = () => "pas du JSON"), 1],
    [
      "erreur",
      () =>
        void (reponseCiblee = () => {
          throw new Error("panne");
        }),
      1,
    ],
  ])("%s : article déposé, avis gardés", async (_nom, preparer, appels) => {
    preparer();
    const c = await lancer(ports().p);
    expect(cibles).toBe(appels);
    expect(avis(c)).toEqual(expect.arrayContaining([FAUSSE, JUSTE]));
    expect(c.relectureObligatoire).toBe(true);
  });

  it("annulation : relancée", async () => {
    reponseCiblee = () => {
      throw Object.assign(new Error("annulé"), { name: "JobAnnuleError" });
    };
    await expect(lancerContenu(besoin, ports().p)).rejects.toMatchObject({
      name: "JobAnnuleError",
    });
  });

  it("deux passages par l'éditeur : un seul appel", async () => {
    const echec = { id: "B02", etat: "echec", preuve: "p", raison: "r", section: "0" } as never;
    let n = 0;
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: art(FAUSSE),
      problemes: [],
    } as never);
    await lancer(
      ports(async () =>
        n++ === 0 ? { etat: "ok", coutUsd: 0, sortie: sortie("a_corriger", [echec]) } : porteOk,
      ).p,
    );
    expect(vi.mocked(editerForme).mock.calls.length).toBe(2);
    expect(cibles).toBe(1);
  });

  it("reprise : aucun appel, avis à jour", async () => {
    let memorise: unknown;
    const { p } = ports();
    await lancer({
      ...p,
      memoriserArticle: async (_id, a, reecritures, gardes) => {
        memorise = { article: a, reecritures, ...(gardes ? { avis: gardes } : {}) };
      },
    });
    const brief = await vi.mocked(strategeBrief).mock.results[0]!.value;
    cibles = 0;
    const c = await lancer({
      ...p,
      relireBrief: async () => brief,
      relireFaits: async () => [fait],
      relireReprise: async () => memorise as never,
    });
    expect(cibles).toBe(0);
    expect(avis(c)).toEqual([]);
  });
});
