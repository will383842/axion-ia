import { describe, it, expect, vi } from "vitest";
import type { GenerationRequest, GenerationResponse } from "../providers/IProvider";
import {
  PLAFOND_JETONS_RELANCE,
  PLAFOND_JETONS_RELANCE_CLAUDE,
  plafondRelancePour,
  RELANCES_MAX,
  diagnostiquerMetaSortie,
  generateAvecRelance,
  rehausserPlafondJetons,
} from "./relance-sortie";

const mots = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");
const meta150 = "m".repeat(150);

const jsonOk = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ metaDescription: meta150, directAnswer: mots(50), ...over });

function rep(output: string, over: Partial<GenerationResponse> = {}): GenerationResponse {
  return {
    provider: "openai",
    model: "m",
    output,
    tokensInput: 10,
    tokensOutput: 20,
    costUsd: 0.01,
    durationMs: 1,
    ...over,
  };
}

const requete: GenerationRequest = {
  jobId: "j",
  contentType: "blog_article",
  role: "text",
  systemPrompt: "s",
  userPrompt: "u",
  maxTokens: 2600,
};

describe("diagnostiquerMetaSortie", () => {
  it("ne signale rien pour une sortie conforme", () => {
    expect(diagnostiquerMetaSortie(jsonOk())).toEqual([]);
  });
  it("signale metaDescription absente, trop courte, trop longue", () => {
    expect(diagnostiquerMetaSortie(jsonOk({ metaDescription: undefined }))).toHaveLength(1);
    expect(diagnostiquerMetaSortie(jsonOk({ metaDescription: "court" }))).toHaveLength(1);
    expect(diagnostiquerMetaSortie(jsonOk({ metaDescription: "x".repeat(300) }))).toHaveLength(1);
  });
  it("signale directAnswer absent ou hors norme", () => {
    expect(diagnostiquerMetaSortie(jsonOk({ directAnswer: "" }))).toHaveLength(1);
    expect(diagnostiquerMetaSortie(jsonOk({ directAnswer: mots(10) }))).toHaveLength(1);
    expect(diagnostiquerMetaSortie(jsonOk({ directAnswer: mots(200) }))).toHaveLength(1);
  });
  it("ne juge pas un JSON illisible (le générateur gère)", () => {
    expect(diagnostiquerMetaSortie("pas du json")).toEqual([]);
  });
});

describe("rehausserPlafondJetons", () => {
  it("monte de 50 % et reste borné", () => {
    expect(rehausserPlafondJetons(2600)).toBe(3900);
    expect(rehausserPlafondJetons(PLAFOND_JETONS_RELANCE)).toBe(PLAFOND_JETONS_RELANCE);
    expect(rehausserPlafondJetons(undefined)).toBe(6144);
  });
  it("chemin OpenAI : jamais plus de 16000 ; Claude : jusqu'à 24000", () => {
    expect(PLAFOND_JETONS_RELANCE).toBe(16_000);
    expect(rehausserPlafondJetons(12_000)).toBe(16_000);
    expect(rehausserPlafondJetons(15_000)).toBe(16_000);
    expect(rehausserPlafondJetons(12_000, PLAFOND_JETONS_RELANCE_CLAUDE)).toBe(18_000);
    expect(rehausserPlafondJetons(20_000, PLAFOND_JETONS_RELANCE_CLAUDE)).toBe(24_000);
  });
});

describe("plafondRelancePour (même test que provider-router)", () => {
  it("OpenAI (pas de blogClaudeRole, ou interrupteur éteint) : 16000", () => {
    vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "true");
    expect(plafondRelancePour({ contentType: "blog_article" })).toBe(16_000);
    vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "false");
    expect(plafondRelancePour({ contentType: "blog_article", blogClaudeRole: "ecriture" })).toBe(
      16_000,
    );
    vi.unstubAllEnvs();
  });
  it("Claude (rôle + interrupteur + type autorisé) : 24000", () => {
    vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "true");
    expect(plafondRelancePour({ contentType: "blog_article", blogClaudeRole: "ecriture" })).toBe(
      24_000,
    );
    vi.unstubAllEnvs();
  });
  it("une relance après coupure sur le chemin OpenAI ne demande jamais plus de 16000", async () => {
    vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "true");
    const generer = vi.fn().mockResolvedValue(rep("{", { tronque: true }));
    await generateAvecRelance(generer, { ...requete, maxTokens: 15_000 });
    const demandes = generer.mock.calls.map((c) => (c[0] as GenerationRequest).maxTokens ?? 0);
    expect(demandes.length).toBeGreaterThan(1);
    expect(Math.max(...demandes)).toBeLessThanOrEqual(16_000);
    vi.unstubAllEnvs();
  });
});

describe("generateAvecRelance : relancesForme (C44)", () => {
  it("relancesForme:false ne relance pas pour une méta hors norme ; le défaut relance toujours", async () => {
    const horsNorme = rep(JSON.stringify({ metaDescription: "trop courte", directAnswer: "non" }));
    const genOff = vi.fn().mockResolvedValue(horsNorme);
    await generateAvecRelance(genOff, requete, { controleMeta: true, relancesForme: false });
    expect(genOff).toHaveBeenCalledTimes(1);
    const genDefaut = vi.fn().mockResolvedValue(horsNorme);
    await generateAvecRelance(genDefaut, requete, { controleMeta: true });
    expect(genDefaut.mock.calls.length).toBeGreaterThan(1);
  });
  it("relancesForme:false garde la relance d'une sortie tronquée", async () => {
    const gen = vi
      .fn()
      .mockResolvedValueOnce(rep("{coupé", { tronque: true }))
      .mockResolvedValueOnce(rep(jsonOk()));
    await generateAvecRelance(gen, requete, { controleMeta: true, relancesForme: false });
    expect(gen).toHaveBeenCalledTimes(2);
  });
});

describe("generateAvecRelance", () => {
  it("un seul appel quand tout est conforme", async () => {
    const gen = vi.fn().mockResolvedValue(rep(jsonOk()));
    const r = await generateAvecRelance(gen, requete, { controleMeta: true });
    expect(gen).toHaveBeenCalledTimes(1);
    expect(r.relances).toBe(0);
    expect(r.tronque).toBeUndefined();
  });

  it("relance une sortie coupée avec un plafond relevé, et cumule le coût", async () => {
    const gen = vi
      .fn()
      .mockResolvedValueOnce(rep("{coupé", { tronque: true }))
      .mockResolvedValueOnce(rep(jsonOk()));
    const r = await generateAvecRelance(gen, requete, { controleMeta: true });
    expect(gen).toHaveBeenCalledTimes(2);
    expect((gen.mock.calls[1]![0] as GenerationRequest).maxTokens).toBe(3900);
    expect(r.relances).toBe(1);
    expect(r.costUsd).toBeCloseTo(0.02);
    expect(r.tokensOutput).toBe(40);
    expect(r.tronque).toBeUndefined();
  });

  it("reste tronquée après les relances : drapeau levé, nombre d'appels borné", async () => {
    const gen = vi.fn().mockResolvedValue(rep("{coupé", { tronque: true }));
    const r = await generateAvecRelance(gen, requete);
    expect(gen).toHaveBeenCalledTimes(1 + RELANCES_MAX);
    expect(r.tronque).toBe(true);
    expect(r.relances).toBe(RELANCES_MAX);
  });

  it("relance quand la meta description est hors norme, avec le retour dans le prompt", async () => {
    const gen = vi
      .fn()
      .mockResolvedValueOnce(rep(jsonOk({ metaDescription: "court" })))
      .mockResolvedValueOnce(rep(jsonOk()));
    const r = await generateAvecRelance(gen, requete, { controleMeta: true });
    expect(gen).toHaveBeenCalledTimes(2);
    expect((gen.mock.calls[1]![0] as GenerationRequest).userPrompt).toContain("metaDescription");
    expect((gen.mock.calls[1]![0] as GenerationRequest).maxTokens).toBe(2600);
    expect(r.relances).toBe(1);
  });

  it("sans controleMeta, une meta hors norme ne relance pas", async () => {
    const gen = vi.fn().mockResolvedValue(rep(jsonOk({ metaDescription: "court" })));
    await generateAvecRelance(gen, requete);
    expect(gen).toHaveBeenCalledTimes(1);
  });

  it("garde la meilleure sortie si la relance meta est pire (non-régression)", async () => {
    const gen = vi
      .fn()
      .mockResolvedValueOnce(rep(jsonOk({ metaDescription: "court" })))
      .mockResolvedValueOnce(rep("pas du json"));
    const r = await generateAvecRelance(gen, requete, { controleMeta: true });
    expect(r.output).toContain("court");
  });

  it("à gravité égale, la première sortie reste retenue (une relance n'écrase pas sans gain)", async () => {
    const gen = vi
      .fn()
      .mockResolvedValueOnce(rep(jsonOk({ metaDescription: "premiere" })))
      .mockResolvedValue(rep(jsonOk({ metaDescription: "seconde" })));
    const r = await generateAvecRelance(gen, requete, { controleMeta: true });
    expect(r.output).toContain("premiere");
  });

  it("s'arrête quand le plafond de coût est atteint", async () => {
    const gen = vi.fn().mockResolvedValue(rep("{coupé", { tronque: true, costUsd: 0.2 }));
    const r = await generateAvecRelance(gen, requete, { plafondCoutUsd: 0.1 });
    expect(gen).toHaveBeenCalledTimes(1);
    expect(r.tronque).toBe(true);
  });

  it("le coût déjà engagé par l'appelant compte dans le plafond", async () => {
    const gen = vi.fn().mockResolvedValue(rep("{coupé", { tronque: true }));
    await generateAvecRelance(gen, requete, { plafondCoutUsd: 0.1, coutDejaEngageUsd: 0.1 });
    expect(gen).toHaveBeenCalledTimes(1);
  });

  it("propage une erreur du fournisseur", async () => {
    const gen = vi.fn().mockRejectedValue(new Error("boom"));
    await expect(generateAvecRelance(gen, requete)).rejects.toThrow("boom");
  });
});

describe("jetonsDuSecondEssai (JSON coupé → +50 % au second essai)", () => {
  it("rehausse de 50 % quand le premier essai a été coupé", async () => {
    const { jetonsDuSecondEssai } = await import("./relance-sortie");
    expect(jetonsDuSecondEssai(12_000, true)).toBe(16_000);
    expect(jetonsDuSecondEssai(12_000, true, PLAFOND_JETONS_RELANCE_CLAUDE)).toBe(18_000);
  });
  it("laisse inchangé sinon, et ne dépasse jamais le plafond de relance", async () => {
    const { jetonsDuSecondEssai } = await import("./relance-sortie");
    expect(jetonsDuSecondEssai(12_000, false)).toBe(12_000);
    expect(jetonsDuSecondEssai(15_000, true)).toBe(PLAFOND_JETONS_RELANCE);
  });
});
