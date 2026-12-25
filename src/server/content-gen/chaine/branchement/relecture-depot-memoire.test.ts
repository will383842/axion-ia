/** Texte déposé : la vérification finale payée est rangée à côté du texte, puis reprise à la relance. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  sortie: {} as Record<string, unknown>,
  statut: "running_qa",
  decision: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const contentGenJob = {
    findUnique: async () => ({
      id: "job-1",
      status: m.statut,
      createdBy: "depot-manuel",
      contentType: "blog_from_title",
      inputPayload: {},
      outputJsonRaw: m.sortie,
      costUsd: 0,
    }),
    updateMany: async (a: {
      where: { status: string };
      data: { outputJsonRaw: Record<string, unknown> };
    }) => {
      if (a.where.status !== m.statut) return { count: 0 };
      m.sortie = a.data.outputJsonRaw;
      return { count: 1 };
    },
  };
  return {
    prisma: {
      contentGenJob,
      $transaction: async (f: (tx: unknown) => Promise<unknown>) => f({ contentGenJob }),
    },
  };
});
vi.mock("../../shared/generation-log", () => ({ logStep: async () => undefined }));
vi.mock("../../config-store", () => ({ readContentGenConfigDirect: vi.fn() }));
vi.mock("../../fact-check/fact-check-claude", async (orig) => ({
  ...(await orig<object>()),
  decisionFactCheckClaude: m.decision,
}));

import {
  CLE_VERIFICATION_PAYEE,
  lireMemoireVerification,
  type MemoireVerification,
} from "../../fact-check/memoire-verification-finale";
import { PLAN_COMPLET } from "../../plan-365/plan-complet";
import {
  dependancesRelecture,
  traiterChaineRelecture,
  type DependancesRelecture,
  type FinRelecture,
} from "./relecture-depot-io";

const MEMOIRE: MemoireVerification = {
  version: 1,
  dossier: null,
  lots: [
    {
      empreinte: "e1",
      verifieLe: new Date().toISOString(),
      resultat: {
        phrases: [{ phrase: "p", statut: "a_retirer", url: null, via: null, note: "" }],
        aRetirer: ["p"],
        recherches: 0,
        lectures: 0,
        coutUsd: 0.4,
        sources: [],
      },
    },
  ],
};
const TEXTE = { slug: "notes", directAnswer: "Oui.", bodyHtml: "<p>Texte.</p>", faq: [] };
const demande = { jobId: "job-1", contentType: "blog_from_title", texte: "p", dejaPayee: null };

beforeEach(() => {
  m.sortie = { ...TEXTE };
  m.statut = "running_qa";
  m.decision.mockReset().mockResolvedValue({ barriere: null, sources: [], coutUsd: 0 });
  vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("vérification finale d'un texte déposé", () => {
  it("rangée à côté du texte, relue à la relance", async () => {
    await dependancesRelecture.verifierFaits(demande);
    await m.decision.mock.calls[0]![2].memoire.enregistrer(MEMOIRE);
    expect(m.sortie).toEqual({ ...TEXTE, [CLE_VERIFICATION_PAYEE]: MEMOIRE });
    await dependancesRelecture.verifierFaits({
      ...demande,
      dejaPayee: lireMemoireVerification(m.sortie),
    });
    expect(m.decision.mock.calls[1]![2].memoire.lire()).toEqual(MEMOIRE);
  });

  it("job sorti de la relecture : jamais réécrit", async () => {
    await dependancesRelecture.verifierFaits(demande);
    m.statut = "needs_review";
    await m.decision.mock.calls[0]![2].memoire.enregistrer(MEMOIRE);
    expect(m.sortie).toEqual(TEXTE);
  });

  it("réglage éteint : même appel qu'avant, sans mémoire", async () => {
    vi.stubEnv("CONTENU_PLAFOND_VERIFICATION_V1", undefined);
    await dependancesRelecture.verifierFaits({ ...demande, dejaPayee: MEMOIRE });
    expect(m.decision).toHaveBeenCalledWith({
      jobId: "job-1",
      contentType: "blog_from_title",
      texte: "p",
    });
  });

  it("fin de tâche : la mémoire ne reste pas dans le texte rendu", async () => {
    m.sortie = { ...TEXTE, [CLE_VERIFICATION_PAYEE]: MEMOIRE };
    const terminer = vi.fn(async (_id: string, _fin: FinRelecture) => undefined);
    const deps: DependancesRelecture = {
      ...dependancesRelecture,
      env: {},
      estStub: () => false,
      terminer,
      plan: PLAN_COMPLET,
    };
    expect(await traiterChaineRelecture("job-1", { derniereTentative: false }, deps)).toBe(
      "repli_humain",
    );
    expect(terminer.mock.calls[0]![1].sortie).not.toHaveProperty(CLE_VERIFICATION_PAYEE);
    expect(terminer.mock.calls[0]![1].sortie).toMatchObject(TEXTE);
  });

  it("relance de la tâche : la mémoire du job est transmise à la vérification", async () => {
    m.sortie = { ...TEXTE, [CLE_VERIFICATION_PAYEE]: MEMOIRE };
    const sujet = PLAN_COMPLET[0]!;
    const deps: DependancesRelecture = {
      ...dependancesRelecture,
      env: {
        CONTENT_CHAINE_EDITORIALE: "true",
        CONTENT_CHAINE_ROLE_COLLECTEUR: "true",
        CONTENT_CHAINE_ROLE_REDACTEUR: "true",
        CONTENT_CHAINE_ROLE_EXPERT: "true",
        CONTENT_CHAINE_ROLE_VERIFICATEUR: "true",
        CONTENT_CHAINE_ROLE_EDITEUR: "true",
        CONTENT_GEN_FACTCHECK_CLAUDE: "true",
        CONTENT_GEN_BLOG_CLAUDE: "true",
        CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
      },
      estStub: () => false,
      consoleAllumee: async () => true,
      lireJob: async (id) => ({
        ...(await dependancesRelecture.lireJob(id))!,
        inputPayload: { plan365: { id: sujet.id, motCle: sujet.motCle } },
      }),
      poserPlafondJob: async () => undefined,
      coutParRole: async () => ({}),
      lancer: async () => ({
        issue: "a_relire",
        contenu: {
          contenuId: "job-1",
          titre: "T",
          metaDescription: "M",
          article: { ...TEXTE, h1DansSortieBrute: false },
          faits: [],
          note: 90,
          versionPorte: "v1",
          reecrituresFaites: 0,
          coutUsd: 0,
          relectureObligatoire: false,
        },
      }),
      terminer: async () => undefined,
      journaliser: async () => undefined,
      plan: [sujet],
    };
    await traiterChaineRelecture("job-1", { derniereTentative: false }, deps);
    expect(m.decision).toHaveBeenCalledTimes(1);
    expect(m.decision.mock.calls[0]![2].memoire.lire()).toEqual(MEMOIRE);
  });
});
