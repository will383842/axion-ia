/** Lot L6a (conception § 6, tests 24, 26, 27 côté worker) : tâche `chaine-relecture`, dépendances injectées. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../../shared/generation-log", () => ({ logStep: vi.fn() }));
vi.mock("../../strategie/carte-requetes-source", () => ({ chargerCarteRequetes: vi.fn() }));
vi.mock("../../config-store", () => ({ readContentGenConfigDirect: vi.fn() }));
vi.mock("../../porte-qualite-contexte-reel-io", () => ({ enrichirContexteReel: vi.fn() }));
vi.mock("../orchestrateur", async (orig) => ({
  ...(await orig<typeof import("../orchestrateur")>()),
  lancerRelecture: vi.fn(),
}));

import { chargerCarteRequetes } from "../../strategie/carte-requetes-source";
import { lancerRelecture } from "../orchestrateur";
import type { SujetPlan365 } from "../../plan-365/types";
import { PanneEcriture, type ContenuARelire, type IssueContenu } from "../orchestrateur";
import { ChaineEteinteError } from "../roles/interrupteur";
import {
  NOM_TACHE_RELECTURE,
  dependancesRelecture,
  traiterChaineRelecture,
  type DependancesRelecture,
  type FinRelecture,
  type JobARelire,
} from "./relecture-depot-io";

const sujet: SujetPlan365 = {
  n: 4,
  jourCible: "2026-12-04",
  id: "E04",
  question: "Peut-on enfin arrêter de saisir les notes de frais à la main ?",
  motCle: "automatiser les notes de frais",
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: null,
  activiteSlug: null,
  titreDate: false,
};

const ENV_ALLUME = {
  CONTENT_CHAINE_EDITORIALE: "true",
  CONTENT_CHAINE_ROLE_COLLECTEUR: "true",
  CONTENT_CHAINE_ROLE_REDACTEUR: "true",
  CONTENT_CHAINE_ROLE_EXPERT: "true",
  CONTENT_CHAINE_ROLE_VERIFICATEUR: "true",
  CONTENT_CHAINE_ROLE_EDITEUR: "true",
};

const job: JobARelire = {
  id: "job-1",
  status: "running_qa",
  createdBy: "depot-manuel",
  contentType: "blog_from_title",
  inputPayload: { plan365: { id: "E04", motCle: sujet.motCle } },
  sortie: {
    slug: "notes",
    directAnswer: "Oui.",
    bodyHtml: "<h2>Partie</h2><p>Texte.</p>",
    faq: [],
  },
  coutUsd: 0,
};

const contenu: ContenuARelire = {
  contenuId: "job-1",
  titre: "T",
  metaDescription: "M",
  article: {
    directAnswer: "Oui, mieux.",
    bodyHtml: "<h2>Partie</h2><p>Mieux.</p>",
    faq: [],
    h1DansSortieBrute: false,
  },
  faits: [],
  note: 90,
  versionPorte: "v1",
  reecrituresFaites: 0,
  coutUsd: 0.7,
  relectureObligatoire: false,
};

function montage(
  over: Partial<DependancesRelecture> = {},
  issue: IssueContenu | Error = { issue: "a_relire", contenu },
) {
  const terminer = vi.fn(async (_id: string, _fin: FinRelecture) => undefined);
  const lancer = vi.fn(async () => {
    if (issue instanceof Error) throw issue;
    return issue;
  });
  const verifierFaits = vi.fn(async () => ({
    barriere: null,
    sources: [],
    affirmations: 2,
    coutUsd: 0.2,
    recherches: 1,
  }));
  const deps: DependancesRelecture = {
    env: ENV_ALLUME,
    maintenant: () => new Date("2026-12-05T10:00:00Z"),
    estStub: () => false,
    consoleAllumee: async () => true,
    lireJob: async () => job,
    poserPlafondJob: vi.fn(async () => undefined),
    lancer,
    coutParRole: async () => ({}),
    verifierFaits,
    terminer,
    replierEnRelectureHumaine: vi.fn(async () => true),
    journaliser: async () => undefined,
    plan: [sujet],
    ...over,
  };
  return { deps, terminer, lancer, verifierFaits };
}
const dernier = { derniereTentative: false };

describe("traiterChaineRelecture", () => {
  it("le nom de la tâche est stable (écrit dans la file par L6b)", () => {
    expect(NOM_TACHE_RELECTURE).toBe("chaine-relecture");
  });

  it("test 24/26 : issue favorable -> needs_review (une seule fin), texte relu, aucun marqueur sans fact-check actif", async () => {
    const { deps, terminer, verifierFaits } = montage();
    expect(await traiterChaineRelecture("job-1", dernier, deps)).toBe("a_relire");
    expect(terminer).toHaveBeenCalledTimes(1);
    const fin = terminer.mock.calls[0]![1];
    expect(fin.motif).toBeNull();
    expect(fin.coutUsd).toBeCloseTo(0.7);
    expect(fin.sortie["directAnswer"]).toBe("Oui, mieux.");
    expect(fin.sortie["slug"]).toBe("notes");
    expect("factCheckClaudePasse" in fin.sortie).toBe(false);
    expect(verifierFaits).not.toHaveBeenCalled();
  });

  it("fact-check Claude actif : c'est CE code qui pose le marqueur, et le coût s'ajoute", async () => {
    const { deps, terminer, verifierFaits } = montage({
      env: {
        ...ENV_ALLUME,
        CONTENT_GEN_FACTCHECK_CLAUDE: "true",
        CONTENT_GEN_BLOG_CLAUDE: "true",
        CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
      },
    });
    await traiterChaineRelecture("job-1", dernier, deps);
    expect(verifierFaits).toHaveBeenCalledTimes(1);
    const fin = terminer.mock.calls[0]![1];
    expect(fin.sortie["factCheckClaudePasse"]).toBe(true);
    expect(fin.coutUsd).toBeCloseTo(0.9);
  });

  it("fact-check Claude en erreur : barrière, jamais de marqueur (échec fermé)", async () => {
    const { deps, terminer } = montage({
      env: {
        ...ENV_ALLUME,
        CONTENT_GEN_FACTCHECK_CLAUDE: "true",
        CONTENT_GEN_BLOG_CLAUDE: "true",
        CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
      },
      verifierFaits: async () => {
        throw new Error("api");
      },
    });
    await traiterChaineRelecture("job-1", dernier, deps);
    const fin = terminer.mock.calls[0]![1];
    expect("factCheckClaudePasse" in fin.sortie).toBe(false);
    expect(JSON.stringify(fin.sortie["barrieresRelecture"])).toContain("fact-check-claude");
  });

  it("test 26 : toute issue non favorable mène aussi à needs_review, jamais à cancelled, texte de l'auteur intact", async () => {
    for (const issue of [
      {
        issue: "abandonne",
        code: "dossier_insuffisant",
        raison: "r",
        etatAtteint: "faits",
        coutUsd: 0.3,
      },
      { issue: "en_attente", raison: "B04", coutUsd: 0.5 },
      { issue: "a_trancher", criteres: ["B05"], coutUsd: 0.5 },
      { issue: "reporte", coutUsd: 0.1 },
    ] as IssueContenu[]) {
      const { deps, terminer } = montage({}, issue);
      const r = await traiterChaineRelecture("job-1", dernier, deps);
      expect(["non_favorable", "repli_humain"]).toContain(r);
      expect(terminer).toHaveBeenCalledTimes(1);
      const fin = terminer.mock.calls[0]![1];
      expect(fin.sortie["bodyHtml"]).toBe(job.sortie!["bodyHtml"]);
      expect(fin.motif).toMatch(/^chaine_/);
    }
  });

  it("chaîne éteinte, console éteinte ou stub : repli humain, AUCUN appel, AUCUN plafond posé", async () => {
    for (const over of [
      { env: {} },
      { consoleAllumee: async () => false },
      { estStub: () => true },
      { env: { ...ENV_ALLUME, CONTENT_CHAINE_ROLE_EDITEUR: "false" } },
    ] as Array<Partial<DependancesRelecture>>) {
      const { deps, terminer, lancer } = montage(over);
      expect(await traiterChaineRelecture("job-1", dernier, deps)).toBe("repli_humain");
      expect(lancer).not.toHaveBeenCalled();
      expect(deps.poserPlafondJob).not.toHaveBeenCalled();
      expect(terminer).toHaveBeenCalledTimes(1);
    }
  });

  it("idempotence : un job qui n'est plus running_qa, ou d'un autre créateur, ou déjà traité, est ignoré", async () => {
    for (const j of [
      { ...job, status: "needs_review" },
      { ...job, createdBy: "autre" },
      { ...job, sortie: { ...job.sortie!, chaine: { issue: "a_relire" } } },
    ]) {
      const { deps, terminer, lancer } = montage({ lireJob: async () => j });
      expect(await traiterChaineRelecture("job-1", dernier, deps)).toBe("ignore");
      expect(lancer).not.toHaveBeenCalled();
      expect(terminer).not.toHaveBeenCalled();
    }
    const { deps } = montage({ lireJob: async () => null });
    expect(await traiterChaineRelecture("j", dernier, deps)).toBe("ignore");
  });

  it("chaîne éteinte ou plafond en cours de route : repli humain, pas d'erreur", async () => {
    const { deps, terminer } = montage(
      {},
      new ChaineEteinteError("plafond du blog Claude atteint"),
    );
    expect(await traiterChaineRelecture("job-1", dernier, deps)).toBe("repli_humain");
    expect(terminer).toHaveBeenCalledTimes(1);
    expect(terminer.mock.calls[0]![1].sortie).toMatchObject({
      chaine: { motif: "reportee", detail: "plafond du blog Claude atteint" },
    });
  });

  it("panne d'écriture : remonte (BullMQ retente) ; à la DERNIÈRE tentative, repli humain (l'article n'est jamais caché)", async () => {
    const { deps, terminer } = montage({}, new PanneEcriture(new Error("base")));
    await expect(
      traiterChaineRelecture("job-1", { derniereTentative: false }, deps),
    ).rejects.toBeInstanceOf(PanneEcriture);
    expect(terminer).not.toHaveBeenCalled();
    expect(await traiterChaineRelecture("job-1", { derniereTentative: true }, deps)).toBe(
      "repli_humain",
    );
    expect(deps.replierEnRelectureHumaine).toHaveBeenCalledWith("job-1", "chaine_erreur");
  });

  it("relecture 1c : une erreur de LECTURE du job, à la dernière tentative, passe aussi par le repli de secours", async () => {
    const { deps } = montage({
      lireJob: async () => {
        throw new Error("base");
      },
    });
    await expect(
      traiterChaineRelecture("job-1", { derniereTentative: false }, deps),
    ).rejects.toThrow("base");
    expect(deps.replierEnRelectureHumaine).not.toHaveBeenCalled();
    expect(await traiterChaineRelecture("job-1", { derniereTentative: true }, deps)).toBe(
      "repli_humain",
    );
    expect(deps.replierEnRelectureHumaine).toHaveBeenCalledWith("job-1", "chaine_erreur");
  });

  it("relecture 1c : l'écriture d'un repli « éteinte » qui échoue, à la dernière tentative, tombe sur le repli de secours", async () => {
    const { deps } = montage({
      env: {},
      terminer: vi.fn(async () => {
        throw new Error("écriture");
      }),
    });
    expect(await traiterChaineRelecture("job-1", { derniereTentative: true }, deps)).toBe(
      "repli_humain",
    );
    expect(deps.replierEnRelectureHumaine).toHaveBeenCalledTimes(1);
  });

  it("ancienne forme de la charge (motCle = question, d'avant #3948) : la chaîne relit, pas de repli", async () => {
    const { deps, lancer } = montage({
      lireJob: async () => ({
        ...job,
        inputPayload: { plan365: { id: "E04", motCle: sujet.question } },
      }),
    });
    expect(await traiterChaineRelecture("job-1", dernier, deps)).toBe("a_relire");
    expect(lancer).toHaveBeenCalledTimes(1);
  });

  it("charge illisible : repli humain", async () => {
    const { deps, lancer } = montage({ lireJob: async () => ({ ...job, inputPayload: {} }) });
    expect(await traiterChaineRelecture("job-1", dernier, deps)).toBe("repli_humain");
    expect(lancer).not.toHaveBeenCalled();
  });
});

describe("voie dépôt : carte des requêtes vide", () => {
  it("la relecture tourne quand même ; seules les fonctions de carte lèvent, au premier appel", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(chargerCarteRequetes).mockResolvedValue({
      carte: new Map(),
      proprietaire: () => null,
    } as never);
    let ports: Parameters<typeof lancerRelecture>[1] | undefined;
    vi.mocked(lancerRelecture).mockImplementation(async (_d, p) => {
      ports = p;
      return { issue: "a_relire", contenu };
    });
    const issue = await dependancesRelecture.lancer(
      { besoin: {} } as never,
      "job-1",
      "blog_from_title",
    );
    expect(issue).toMatchObject({ issue: "a_relire" });
    expect(() => ports!.urlCouvrante("x")).toThrow(ChaineEteinteError);
    expect(() => ports!.pagesReelles?.("x")).toThrow(ChaineEteinteError);
    warn.mockRestore();
  });
});
