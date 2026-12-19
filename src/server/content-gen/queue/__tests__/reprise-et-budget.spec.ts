// @vitest-environment node
/**
 * Reprise après génération payée, budget cumulé par job, erreurs OpenAI non relançables,
 * coupe-circuit sans épuisement des tentatives, tolérance P2002 seule (constats 2, 4, 5, 7).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { UnrecoverableError } from "bullmq";
import { describe, expect, it, vi } from "vitest";
import { ProviderError } from "@/server/content-gen/providers/IProvider";
import {
  PLAFOND_JOB_USD_DEFAUT,
  BudgetJobEpuiseError,
  STATUTS_ECRITURE_BROUILLON,
  brouillonDepuisSortie,
  contexteDuBrouillon,
  creerFicheRelecture,
  sauvegarderBrouillon,
  erreurNonRelancableOpenAI,
  estConflitUnique,
  plafondJobUsd,
  reprendreBrouillon,
  verifierBudgetJob,
} from "../reprise-et-budget";

const sortie = { title: "T", bodyHtml: "<p>x</p>", totalCostUsd: 0.12 } as never;

describe("brouillon de génération (constat 2)", () => {
  it("marque la sortie payée et la rend à l'identique à la reprise", () => {
    const b = brouillonDepuisSortie(sortie);
    expect(b["generationTerminee"]).toBe(true);
    const repris = reprendreBrouillon(b, undefined) as unknown as Record<string, unknown>;
    expect(repris["title"]).toBe("T");
    expect(repris["generationTerminee"]).toBeUndefined();
  });
  it("ne reprend rien sans marqueur, ni avec un retour du juge, ni sans titre", () => {
    expect(reprendreBrouillon(null, undefined)).toBeNull();
    expect(reprendreBrouillon({ title: "T", bodyHtml: "x" }, undefined)).toBeNull();
    expect(reprendreBrouillon(brouillonDepuisSortie(sortie), "corrige ceci")).toBeNull();
    expect(reprendreBrouillon({ generationTerminee: true }, undefined)).toBeNull();
  });
});

describe("budget cumulé par job (constat 5)", () => {
  it("plafond par défaut, surcharge valide, repli sur valeur illisible ou nulle", () => {
    expect(plafondJobUsd({})).toBe(PLAFOND_JOB_USD_DEFAUT);
    expect(plafondJobUsd({ CONTENT_GEN_PLAFOND_JOB_USD: "2.5" })).toBe(2.5);
    expect(plafondJobUsd({ CONTENT_GEN_PLAFOND_JOB_USD: "abc" })).toBe(PLAFOND_JOB_USD_DEFAUT);
    expect(plafondJobUsd({ CONTENT_GEN_PLAFOND_JOB_USD: "0" })).toBe(PLAFOND_JOB_USD_DEFAUT);
  });
  it("refuse sans relance une fois le plafond atteint", async () => {
    await expect(verifierBudgetJob("j", async () => 1.3, 1.2)).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
    await expect(verifierBudgetJob("j", async () => 1.2, 1.2)).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
  });
  it("laisse passer sous le plafond, et si le registre est illisible", async () => {
    await expect(verifierBudgetJob("j", async () => 0.3, 1.2)).resolves.toBeUndefined();
    await expect(
      verifierBudgetJob("j", async () => Promise.reject(new Error("base")), 1.2),
    ).resolves.toBeUndefined();
  });
  it("OpenAI : filtre de contenu, clé refusée et erreurs non relançables deviennent définitives", () => {
    const e = (code: ConstructorParameters<typeof ProviderError>[1], retryable: boolean) =>
      new ProviderError("x", code, "openai", retryable);
    expect(erreurNonRelancableOpenAI(e("content_filter", false))).toBeInstanceOf(
      UnrecoverableError,
    );
    expect(erreurNonRelancableOpenAI(e("auth_failed", false))).toBeInstanceOf(UnrecoverableError);
    expect(erreurNonRelancableOpenAI(e("quota_exhausted", true))).toBeInstanceOf(
      UnrecoverableError,
    );
    expect(erreurNonRelancableOpenAI(e("down", true))).toBeNull();
    expect(
      erreurNonRelancableOpenAI(new ProviderError("x", "down", "anthropic", false)),
    ).toBeNull();
    expect(erreurNonRelancableOpenAI(new Error("autre"))).toBeNull();
  });
});

describe("fiche de relecture (constat 7)", () => {
  it("ne reconnaît que le conflit d'unicité P2002", () => {
    expect(estConflitUnique({ code: "P2002" })).toBe(true);
    expect(estConflitUnique({ code: "P1001" })).toBe(false);
    expect(estConflitUnique(new Error("coupure"))).toBe(false);
    expect(estConflitUnique(null)).toBe(false);
  });
});

describe("worker content-gen : câblage (constats 2, 4, 5, 7, 8)", () => {
  const src = readFileSync(
    join(process.cwd(), "src/server/queue/workers/content-gen-worker.ts"),
    "utf8",
  );
  it("publie par enqueuePublish, jamais par un queue.add direct", () => {
    expect(src).toContain("enqueuePublish(");
    expect(src).not.toMatch(/queue\.add\(\s*"publish"/);
  });
  it("le coupe-circuit reporte au lieu de lever", () => {
    expect(src).not.toContain("throw new KillSwitchActiveError()");
    expect(src).toContain("reporterPourCoupeCircuit(");
  });
  it("la fiche ne relance jamais l'erreur, le brouillon est écrit par sauvegarderBrouillon", () => {
    expect(src).toContain("creerFicheRelecture(");
    expect(src).not.toContain("reviewQueue create skipped (likely retry)");
    expect(src).toContain("sauvegarderBrouillon(");
    expect(src).not.toMatch(/outputJsonRaw: brouillonDepuisSortie/);
    expect(src).toContain("reprendreBrouillon(");
    expect(src).toContain("verifierBudgetJob(");
    expect(src).toContain("erreurNonRelancableOpenAI(");
  });
  it("le brouillon est écrit APRÈS leverSiDelaiDepasse (constat 4 de relecture)", () => {
    const iBrouillon = src.indexOf("await sauvegarderBrouillon(");
    const iLever = src.lastIndexOf("leverSiDelaiDepasse(contentGenJobId);", iBrouillon);
    expect(iBrouillon).toBeGreaterThan(0);
    expect(iLever).toBeGreaterThan(0);
    expect(iLever).toBeLessThan(iBrouillon);
    // Aucune écriture du brouillon avant ce point (entre la génération et le contrôle du délai).
    expect(src.indexOf("brouillonASauvegarder = ")).toBeLessThan(iLever);
  });
  it("la reprise réutilise mot-clé, intention et gabarit sans resélectionner", () => {
    expect(src).toContain("contexteDuBrouillon(prevOutput)");
    // Le worker passe par `resoudreSujet` (module sans file), qui porte `doitSelectionnerUnMotCle`.
    expect(src).toContain("contexteRepris,");
    expect(src).toContain("resoudreSujet(");
    expect(src).toContain("resoudrePhoto");
  });
});

describe("écriture du brouillon (constat 4 de relecture)", () => {
  it("passe par updateMany limité aux statuts en cours, contexte compris", async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const ok = await sauvegarderBrouillon(
      { contentGenJob: { updateMany } } as never,
      "j1",
      sortie,
      {
        resolvedKeyword: "formation ia",
        targetSearchIntent: "commercial",
        templateId: "tpl1",
      },
    );
    expect(ok).toBe(true);
    const args = updateMany.mock.calls[0] as unknown as [
      { where: { id: string; status: { in: string[] } }; data: { outputJsonRaw: unknown } },
    ];
    expect(args[0].where.id).toBe("j1");
    expect(args[0].where.status.in).toEqual([
      "running",
      "generating_text",
      "generating_image",
      "running_qa",
    ]);
    expect([...STATUTS_ECRITURE_BROUILLON]).toEqual(args[0].where.status.in);
    const brouillon = args[0].data.outputJsonRaw as Record<string, unknown>;
    expect(contexteDuBrouillon(brouillon)).toEqual({
      resolvedKeyword: "formation ia",
      targetSearchIntent: "commercial",
      templateId: "tpl1",
    });
    // Le contexte n'est pas rendu dans la sortie reprise.
    const repris = reprendreBrouillon(brouillon, undefined) as unknown as Record<string, unknown>;
    expect(repris["title"]).toBe("T");
    expect(repris["contexteGeneration"]).toBeUndefined();
  });
  describe("jeton d'exécution (startedAt)", () => {
    const NOUVEAU = new Date("2026-12-18T12:00:00.000Z");
    const ANCIEN = new Date("2026-12-18T09:00:00.000Z");
    /** Fausse base : applique `status` ET `startedAt` comme la vraie. */
    function base() {
      const ligne = {
        status: "running",
        startedAt: NOUVEAU as Date | null,
        outputJsonRaw: "intact",
      };
      const updateMany = vi.fn(
        async (a: { where: { startedAt?: Date | null }; data: { outputJsonRaw: string } }) => {
          if ("startedAt" in a.where && a.where.startedAt?.getTime() !== ligne.startedAt?.getTime())
            return { count: 0 };
          Object.assign(ligne, a.data);
          return { count: 1 };
        },
      );
      return { ligne, db: { contentGenJob: { updateMany } } as never };
    }
    it("jeton périmé (job relancé depuis) : brouillon inchangé", async () => {
      const { ligne, db } = base();
      expect(await sauvegarderBrouillon(db, "j1", sortie, {}, ANCIEN)).toBe(false);
      expect(ligne.outputJsonRaw).toBe("intact");
    });
    it("jeton courant : brouillon écrit ; sans jeton : comportement d'avant", async () => {
      const a = base();
      expect(await sauvegarderBrouillon(a.db, "j1", sortie, {}, NOUVEAU)).toBe(true);
      expect(a.ligne.outputJsonRaw).not.toBe("intact");
      const b = base();
      expect(await sauvegarderBrouillon(b.db, "j1", sortie, {})).toBe(true);
    });
  });
  it("job clos entre-temps (0 ligne) : rien d'écrasé, pas d'erreur", async () => {
    const updateMany = vi.fn(async () => ({ count: 0 }));
    expect(
      await sauvegarderBrouillon({ contentGenJob: { updateMany } } as never, "j1", sortie, {}),
    ).toBe(false);
  });
  it("panne de base : ne lève pas", async () => {
    const updateMany = vi.fn(async () => {
      throw new Error("coupure");
    });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(
      sauvegarderBrouillon({ contentGenJob: { updateMany } } as never, "j1", sortie, {}),
    ).resolves.toBe(false);
  });
});

describe("fiche de relecture : jamais d'erreur relancée (constat 1 de relecture)", () => {
  it("échec non-P2002 : journalisé, ne lève pas, rend false", async () => {
    const create = vi.fn(async () => {
      throw new Error("coupure de base");
    }) as never;
    const portDeFicheDeRelectureSimul = { reviewQueue: { create } } as never;
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const journaliser = vi.fn();
    await expect(
      creerFicheRelecture(portDeFicheDeRelectureSimul, "j1", { status: "pending" }, journaliser),
    ).resolves.toBe(false);
    expect(err).toHaveBeenCalled();
    expect(journaliser).toHaveBeenCalledOnce();
  });
  it("journal lui-même en panne : ne lève toujours pas", async () => {
    const create = vi.fn(async () => {
      throw new Error("coupure");
    }) as never;
    const portDeFicheDeRelectureSimul = { reviewQueue: { create } } as never;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(
      creerFicheRelecture(portDeFicheDeRelectureSimul, "j1", {}, async () => {
        throw new Error("journal KO");
      }),
    ).resolves.toBe(false);
  });
  it("P2002 : fiche déjà là, succès silencieux", async () => {
    const create = vi.fn(async () => {
      throw Object.assign(new Error("dup"), { code: "P2002" });
    }) as never;
    const portDeFicheDeRelectureSimul = { reviewQueue: { create } } as never;
    const journaliser = vi.fn();
    await expect(
      creerFicheRelecture(portDeFicheDeRelectureSimul, "j1", {}, journaliser),
    ).resolves.toBe(true);
    expect(journaliser).not.toHaveBeenCalled();
  });
  it("succès : la fiche porte le jobId", async () => {
    const create = vi.fn(async () => ({})) as never;
    const portDeFicheDeRelectureSimul = { reviewQueue: { create } } as never;
    await creerFicheRelecture(portDeFicheDeRelectureSimul, "j1", { status: "approved" }, vi.fn());
    expect(create).toHaveBeenCalledWith({ data: { jobId: "j1", status: "approved" } });
  });
  it("le worker n'a plus de throw après l'échec de création", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/queue/workers/content-gen-worker.ts"),
      "utf8",
    );
    expect(src).not.toContain("estConflitUnique(");
  });
});

describe("plafond par job (constat 3 de relecture)", () => {
  it("vaut au moins le plafond d'article quand le chemin Claude est actif", () => {
    expect(plafondJobUsd({}, 3)).toBe(3);
    expect(plafondJobUsd({ CONTENT_GEN_PLAFOND_JOB_USD: "5" }, 3)).toBe(5);
    expect(plafondJobUsd({}, 0)).toBe(PLAFOND_JOB_USD_DEFAUT);
  });
  it("le dépassement lève BudgetJobEpuiseError (attrapée par le worker)", async () => {
    await expect(verifierBudgetJob("j", async () => 2, 1.2)).rejects.toBeInstanceOf(
      BudgetJobEpuiseError,
    );
  });
});
