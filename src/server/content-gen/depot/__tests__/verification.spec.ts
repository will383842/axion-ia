import { describe, expect, it, vi } from "vitest";
import {
  fusionnerVerdict,
  texteAVerifier,
  verifierJobDepose,
  type JobDepose,
  type PortsVerification,
} from "../verification";
import { CREATEUR_DEPOT } from "../depot";
import { SUJET } from "./outils";
import type { DecisionFactCheckClaude } from "../../fact-check/fact-check-claude";

const ENV_ALLUME = {
  CONTENT_GEN_FACTCHECK_CLAUDE: "true",
  CONTENT_GEN_BLOG_CLAUDE: "true",
  CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
};
const SORTIE = {
  title: "T",
  directAnswer: "R",
  bodyHtml: "<p>B</p>",
  faq: [{ question: "q", answer: "a1" }],
  barrieresRelecture: [{ code: "mots", libelle: "court" }],
  heroImageFilePath: "https://x/y.jpg",
};
const JOB: JobDepose = {
  id: "j1",
  status: "needs_review",
  createdBy: CREATEUR_DEPOT,
  contentType: "blog_from_title",
  sortie: SORTIE,
  articleExiste: false,
};
const OK: DecisionFactCheckClaude = {
  barriere: null,
  sources: [{ url: "https://insee.fr", title: "INSEE" }],
  affirmations: 3,
  coutUsd: 0.12,
  recherches: 2,
};

function ports(over: Partial<PortsVerification> = {}, job: JobDepose | null = JOB) {
  const verifier = vi.fn(async () => OK);
  const enregistrer = vi.fn(async () => undefined);
  const marquerDebut = vi.fn(async () => true);
  const p: PortsVerification = {
    env: ENV_ALLUME,
    maintenant: () => new Date("2026-12-05T10:00:00Z"),
    chargerJob: async () => job,
    marquerDebut,
    verifier,
    enregistrer,
    ...over,
  };
  return { p, verifier, enregistrer, marquerDebut };
}

describe("verifierJobDepose : texte transmis aux ports (course avec un remplacement)", () => {
  it("passe le texte lu à marquerDebut et à enregistrer, pour que le port refuse un texte changé", async () => {
    const { p, marquerDebut, enregistrer } = ports();
    await verifierJobDepose(p, [SUJET], { id: "E01" });
    const texte = texteAVerifier(SORTIE);
    expect(marquerDebut).toHaveBeenCalledWith("j1", expect.any(String), texte);
    expect(enregistrer).toHaveBeenCalledWith("j1", expect.anything(), texte);
  });
});

describe("verifierJobDepose", () => {
  it("vérifie, enregistre la preuve et les sources au même endroit qu'un job généré", async () => {
    const { p, verifier, enregistrer } = ports();
    const r = await verifierJobDepose(p, [SUJET], { id: "E01" });
    expect(r.issue).toBe("verifie");
    expect(verifier).toHaveBeenCalledOnce();
    const f = (enregistrer.mock.calls[0] as unknown[])[1] as {
      sortie: Record<string, unknown>;
      passe: boolean;
    };
    expect(f.passe).toBe(true);
    expect(f.sortie.factCheckClaudePasse).toBe(true);
    expect(f.sortie.sourcesFactCheck).toEqual(OK.sources);
    expect(f.sortie.coutFactCheckUsd).toBe(0.12);
    // les autres barrières et la couverture sont gardées
    expect(f.sortie.barrieresRelecture).toEqual([{ code: "mots", libelle: "court" }]);
    expect(f.sortie.heroImageFilePath).toBe("https://x/y.jpg");
  });

  it("envoie le même texte que le worker de génération", () => {
    expect(texteAVerifier(SORTIE)).toBe("T. R. <p>B</p>. a1");
  });

  it("réserve : barrière enregistrée, AUCUNE preuve", async () => {
    const { p, enregistrer } = ports({
      verifier: async () => ({
        ...OK,
        barriere: { code: "fact-check-claude", libelle: "1 contredite" },
      }),
    });
    const r = await verifierJobDepose(p, [SUJET], { id: "E01" });
    expect(r.issue).toBe("reserve");
    const f = (enregistrer.mock.calls[0] as unknown[])[1] as { sortie: Record<string, unknown> };
    expect(f.sortie.factCheckClaudePasse).toBeUndefined();
    expect(f.sortie.barrieresRelecture).toEqual([
      { code: "mots", libelle: "court" },
      { code: "fact-check-claude", libelle: "1 contredite" },
    ]);
  });

  it("une erreur de l'appel n'est jamais « vérifié » (échec fermé)", async () => {
    const { p, enregistrer } = ports({
      verifier: async () => {
        throw new Error("plafond atteint");
      },
    });
    const r = await verifierJobDepose(p, [SUJET], { id: "E01" });
    expect(r.issue).toBe("reserve");
    const f = (enregistrer.mock.calls[0] as unknown[])[1] as { sortie: Record<string, unknown> };
    expect(f.sortie.factCheckClaudePasse).toBeUndefined();
  });

  it("n'appelle RIEN quand les drapeaux de la plateforme sont éteints", async () => {
    const { p, verifier, marquerDebut } = ports({ env: {} });
    const r = await verifierJobDepose(p, [SUJET], { id: "E01" });
    expect(r.issue).toBe("refuse");
    expect(r.motifs.join()).toContain("CONTENT_GEN_FACTCHECK_CLAUDE");
    expect(verifier).not.toHaveBeenCalled();
    expect(marquerDebut).not.toHaveBeenCalled();
  });

  it.each([
    ["job absent", null],
    ["job non déposé à la main", { ...JOB, createdBy: "system" }],
    ["job déjà publié", { ...JOB, articleExiste: true }],
    ["job annulé", { ...JOB, status: "cancelled" }],
    ["déjà vérifié", { ...JOB, sortie: { ...SORTIE, factCheckClaudePasse: true } }],
    [
      "vérification en cours",
      { ...JOB, sortie: { ...SORTIE, verificationDepot: { debutLe: "2026-12-05T09:50:00Z" } } },
    ],
  ])("refuse sans appel payant : %s", async (_nom, job) => {
    const { p, verifier } = ports({}, job as JobDepose | null);
    const r = await verifierJobDepose(p, [SUJET], { id: "E01" });
    expect(r.issue).toBe("refuse");
    expect(verifier).not.toHaveBeenCalled();
  });

  it("une vérification restée « en cours » depuis plus de 30 min peut être relancée", async () => {
    const { p, verifier } = ports(
      {},
      { ...JOB, sortie: { ...SORTIE, verificationDepot: { debutLe: "2026-12-05T08:00:00Z" } } },
    );
    const r = await verifierJobDepose(p, [SUJET], { id: "E01" });
    expect(r.issue).toBe("verifie");
    expect(verifier).toHaveBeenCalledOnce();
  });

  it("refuse un second lancement concurrent (marqueur refusé)", async () => {
    const { p, verifier } = ports({ marquerDebut: async () => false });
    const r = await verifierJobDepose(p, [SUJET], { id: "E01" });
    expect(r.issue).toBe("refuse");
    expect(verifier).not.toHaveBeenCalled();
  });

  it("refuse un sujet inconnu", async () => {
    const { p } = ports();
    expect((await verifierJobDepose(p, [SUJET], { id: "Z99" })).issue).toBe("refuse");
  });
});

describe("texteAVerifier : section Sources de la plateforme", () => {
  it("n'envoie à la vérification aucune ligne de la bibliographie générée, mais garde un fait hors liste", async () => {
    const { extractClaims } = await import("../../fact-check/claims-extractor");
    const liste =
      '<section id="sources-axion"><h2>Sources</h2><ul><li><a href="https://x.fr" target="_blank" rel="noopener noreferrer">INSEE 2024 (consulté le 05/12/2026)</a></li></ul></section>';
    const propre = texteAVerifier({ ...SORTIE, bodyHtml: `<p>B</p>\n${liste}` });
    expect(extractClaims(propre)).toEqual([]);
    const triche = texteAVerifier({
      ...SORTIE,
      bodyHtml: `<p>B</p>${liste}<p>Selon la DARES, 62 % des TPE ont gagné du temps.</p>`,
    });
    expect(extractClaims(triche).some((c) => c.kind === "percentage")).toBe(true);
  });
});

describe("fusionnerVerdict", () => {
  it("conserve le détail (constats) de la barrière, comme la génération", () => {
    const detail = { contredites: 1, constats: [{ statut: "refutee", affirmation: "75 %" }] };
    const f = fusionnerVerdict(
      SORTIE,
      {
        ...OK,
        barriere: { code: "fact-check-claude", libelle: "réserve", detail },
      },
      new Date("2026-12-05T10:00:00Z"),
    );
    const b = (f.sortie.barrieresRelecture as Array<{ code: string; detail?: unknown }>).find(
      (x) => x.code === "fact-check-claude",
    );
    expect(b?.detail).toEqual(detail);
  });

  it("retire une ancienne barrière fact-check et l'ancienne preuve quand la vérification aboutit", () => {
    const f = fusionnerVerdict(
      {
        ...SORTIE,
        barrieresRelecture: [{ code: "fact-check-claude", libelle: "ancienne" }],
        verificationDepot: { finLe: "x" },
      },
      OK,
      new Date("2026-12-05T10:00:00Z"),
    );
    expect(f.sortie.barrieresRelecture).toBeUndefined();
    expect(f.sortie.factCheckClaudePasse).toBe(true);
    expect((f.sortie.verificationDepot as { issue: string }).issue).toBe("verifie");
  });
});
