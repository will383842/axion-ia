import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));

import { FactCheckClaudeError } from "@/server/content-gen/clients/claude-search";
import { BlogClaudeRefusError } from "@/server/content-gen/providers/blog-claude-ledger";
import { creerProduireTexte, MAX_TOKENS_PROPOSITION, type DepsProduction } from "../proposer-reel";
import type { OpportuniteEntree } from "../proposer";

const O: OpportuniteEntree = {
  id: "op1",
  cible: "/fr/blog/mon-article",
  typePage: "article",
  action: "titre_meta",
  articleId: "art-1",
  champ: "metaDescription",
  raison: "CTR sous la courbe attendue.",
};
const ACTUEL = "Description actuelle de 3 étapes.";
const CLES = { ANTHROPIC_API_KEY: "sk-ant-aaa", ANTHROPIC_API_KEY_2: "sk-ant-bbb" };

const reponse = (texte: string) => ({
  content: [{ type: "text", text: texte }],
  usage: { input_tokens: 400, output_tokens: 60 },
});

function deps(over: Partial<DepsProduction> = {}) {
  const reserver = vi
    .fn()
    .mockResolvedValue({ model: "claude-sonnet-5-5", reservation: { id: "r1" } });
  const solder = vi.fn().mockResolvedValue(undefined);
  const appeler = vi.fn().mockResolvedValue(reponse("Une description plus claire en 3 étapes."));
  const journal = vi.fn();
  const alerter = vi.fn().mockResolvedValue(true);
  const d: DepsProduction = {
    porteur: { jobId: "job-1", contentType: "blog_article" },
    appeler,
    reserver,
    solder,
    env: CLES,
    journal,
    alerter,
    ...over,
  };
  return { d, reserver, solder, appeler, journal, alerter };
}

describe("produireTexte réel (lot 2)", () => {
  it("réserve le coût AVANT l'appel, puis solde au coût réel", async () => {
    const ordre: string[] = [];
    const { d, reserver, solder, appeler } = deps();
    reserver.mockImplementation(async () => {
      ordre.push("reserver");
      return { model: "claude-sonnet-5-5", reservation: { id: "r1" } };
    });
    appeler.mockImplementation(async () => {
      ordre.push("appeler");
      return reponse("Une description plus claire en 3 étapes.");
    });
    solder.mockImplementation(async () => {
      ordre.push("solder");
    });
    const r = await creerProduireTexte(d)(O, ACTUEL);
    expect(ordre).toEqual(["reserver", "appeler", "solder"]);
    expect(r?.texte).toBe("Une description plus claire en 3 étapes.");
    expect(r?.coutUsd).toBeGreaterThan(0);
    expect(solder.mock.calls[0]![0]).toBe("r1");
    expect(reserver.mock.calls[0]![1]).toBe("court");
    expect(reserver.mock.calls[0]![0]).toMatchObject({
      jobId: "job-1",
      role: "text",
      maxTokens: MAX_TOKENS_PROPOSITION,
    });
  });

  it("le prompt porte le texte actuel et interdit tout chiffre nouveau", async () => {
    const { d, appeler } = deps();
    await creerProduireTexte(d)(O, ACTUEL);
    const corps = appeler.mock.calls[0]![0] as { system: string; messages: { content: string }[] };
    expect(corps.messages[0]!.content).toContain(ACTUEL);
    expect(corps.system).toMatch(/aucun chiffre/i);
    expect(JSON.stringify(corps)).not.toContain("sk-ant");
  });

  it("nettoie guillemets et préfixe de la réponse", async () => {
    const { d, appeler } = deps();
    appeler.mockResolvedValue(reponse("Description : « Une version plus claire. »"));
    expect((await creerProduireTexte(d)(O, ACTUEL))?.texte).toBe("Une version plus claire.");
  });

  it("aucune clé (les 3 vides) : journal d'erreur + alerte, aucun appel, aucune réservation", async () => {
    const { d, reserver, appeler, journal, alerter } = deps({
      env: { ANTHROPIC_API_KEY: "", ANTHROPIC_API_KEY_2: " ", ANTHROPIC_API_KEY_3: "" },
    });
    expect(await creerProduireTexte(d)(O, ACTUEL)).toBeNull();
    expect(reserver).not.toHaveBeenCalled();
    expect(appeler).not.toHaveBeenCalled();
    expect(alerter).toHaveBeenCalledWith("cles_absentes", expect.any(String));
    expect(journal).toHaveBeenCalledWith(expect.stringMatching(/aucune clé/i));
  });

  it("clé factice de build (stub.invalid) : traitée comme absente", async () => {
    const { d, appeler, alerter } = deps({ env: { ANTHROPIC_API_KEY: "stub.invalid" } });
    expect(await creerProduireTexte(d)(O, ACTUEL)).toBeNull();
    expect(appeler).not.toHaveBeenCalled();
    expect(alerter).toHaveBeenCalled();
  });

  it("refus de la porte de coût : null, journal, et les appels suivants s'arrêtent net", async () => {
    const { d, reserver, appeler, journal } = deps();
    reserver.mockRejectedValue(new BlogClaudeRefusError("plafond", "plafond_jour"));
    const produire = creerProduireTexte(d);
    expect(await produire(O, ACTUEL)).toBeNull();
    expect(await produire(O, ACTUEL)).toBeNull();
    expect(reserver).toHaveBeenCalledTimes(1);
    expect(appeler).not.toHaveBeenCalled();
    expect(journal).toHaveBeenCalledWith(expect.stringContaining("plafond_jour"));
  });

  it("toutes les clés épuisées : null, journal, alerte de crédit, jamais d'exception", async () => {
    const { d, appeler, journal, alerter } = deps();
    appeler.mockRejectedValue(
      Object.assign(new Error("Anthropic quota épuisé sk-ant-aaa"), { toutesEpuisees: true }),
    );
    expect(await creerProduireTexte(d)(O, ACTUEL)).toBeNull();
    expect(alerter).toHaveBeenCalledWith("credit_refuse", expect.any(String));
    const lignes = journal.mock.calls.map((c) => String(c[0])).join("\n");
    expect(lignes).toMatch(/épuis/i);
    expect(lignes).not.toContain("sk-ant");
  });

  it("une seule clé, 400 « credit balance » : alerte de crédit et passe arrêtée (un seul appel sur deux candidats)", async () => {
    const { d, appeler, journal, alerter } = deps({ env: { ANTHROPIC_API_KEY: "sk-ant-aaa" } });
    appeler.mockRejectedValue(
      new FactCheckClaudeError("Your credit balance is too low sk-ant-aaa", "appel", 400),
    );
    const produire = creerProduireTexte(d);
    expect(await produire(O, ACTUEL)).toBeNull();
    expect(await produire(O, ACTUEL)).toBeNull();
    expect(appeler).toHaveBeenCalledTimes(1);
    expect(alerter).toHaveBeenCalledWith("credit_refuse", expect.any(String));
    const lignes = journal.mock.calls.map((c) => String(c[0])).join("\n");
    expect(lignes).not.toContain("sk-ant");
  });

  it("une seule clé révoquée (401) : alerte et passe arrêtée", async () => {
    const { d, appeler, alerter } = deps({ env: { ANTHROPIC_API_KEY: "sk-ant-aaa" } });
    appeler.mockRejectedValue(new FactCheckClaudeError("invalid x-api-key", "appel", 401));
    const produire = creerProduireTexte(d);
    expect(await produire(O, ACTUEL)).toBeNull();
    expect(await produire(O, ACTUEL)).toBeNull();
    expect(appeler).toHaveBeenCalledTimes(1);
    expect(alerter).toHaveBeenCalledWith("credit_refuse", expect.any(String));
  });

  it("toutes les clés épuisées : la passe s'arrête aussi (un seul appel sur deux candidats)", async () => {
    const { d, appeler } = deps();
    appeler.mockRejectedValue(Object.assign(new Error("épuisé"), { toutesEpuisees: true }));
    const produire = creerProduireTexte(d);
    await produire(O, ACTUEL);
    await produire(O, ACTUEL);
    expect(appeler).toHaveBeenCalledTimes(1);
  });

  it("une panne passagère (529) n'arrête pas la passe", async () => {
    const { d, appeler, alerter } = deps();
    appeler.mockRejectedValue(new FactCheckClaudeError("HTTP 529", "appel", 529));
    const produire = creerProduireTexte(d);
    await produire(O, ACTUEL);
    await produire(O, ACTUEL);
    expect(appeler).toHaveBeenCalledTimes(2);
    expect(alerter).not.toHaveBeenCalled();
  });

  it("panne de Claude : null et aucune exception (le proposeur n'écrit rien)", async () => {
    const { d, appeler, journal } = deps();
    appeler.mockRejectedValue(new Error("HTTP 529"));
    expect(await creerProduireTexte(d)(O, ACTUEL)).toBeNull();
    expect(journal).toHaveBeenCalled();
  });

  it("clé absente côté appel : la réservation est soldée à zéro", async () => {
    const { d, appeler, solder } = deps();
    appeler.mockRejectedValue(
      Object.assign(new Error("Clé Anthropic absente"), { code: "cle_absente" }),
    );
    expect(await creerProduireTexte(d)(O, ACTUEL)).toBeNull();
    expect(solder).toHaveBeenCalledWith("r1", 0, { input: 0, output: 0 });
  });

  it("usage absent de la réponse : null, réservation maximale conservée", async () => {
    const { d, appeler, solder } = deps();
    appeler.mockResolvedValue({ content: [{ type: "text", text: "Texte." }] });
    expect(await creerProduireTexte(d)(O, ACTUEL)).toBeNull();
    expect(solder).not.toHaveBeenCalled();
  });

  it("réponse vide : null", async () => {
    const { d, appeler } = deps();
    appeler.mockResolvedValue(reponse("   "));
    expect(await creerProduireTexte(d)(O, ACTUEL)).toBeNull();
  });
});
