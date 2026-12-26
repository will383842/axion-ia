import { describe, expect, it, vi } from "vitest";

import { BlogClaudeRefusError } from "../../../providers/blog-claude-ledger";
import { moteursExternes } from "../moteurs";
import { moteurGemini } from "../moteurs/gemini";
import { moteurOpenai } from "../moteurs/openai";
import { moteurPerplexity } from "../moteurs/perplexity";
import { tauxCitation } from "../moteurs/taux";
import type { MoteurExterne } from "../moteurs/types";
import { questionsDuJour, tachePanelGeo } from "../panel";
import { LISTE_PROPOSEE } from "../panel-questions";

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } });

const Q = "Comment former mon équipe à l'IA ?";

describe("adaptateur OpenAI (Responses + recherche web)", () => {
  const reponse = {
    output: [
      { type: "web_search_call", status: "completed" },
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: "TEXTE A NE JAMAIS STOCKER",
            annotations: [
              { type: "url_citation", url: "https://example.fr/a" },
              { type: "url_citation", url: "https://www.axion-ia.com/fr" },
            ],
          },
        ],
      },
    ],
    usage: { input_tokens: 1000, output_tokens: 200 },
  };

  it("n'envoie que la clé en en-tête, ne garde que les URL citées, calcule le coût", async () => {
    const f = vi.fn(async () => json(reponse));
    const m = moteurOpenai("sk-secret", f as never);
    const r = await m.interroger(Q);
    expect(r.urls).toEqual(["https://example.fr/a", "https://www.axion-ia.com/fr"]);
    expect(r.nbRecherches).toBe(1);
    expect(r.coutUsd).toBeGreaterThan(0);
    expect(r.coutUsd).toBeLessThanOrEqual(m.coutMaxUsd());
    // G8 : le moteur rend le texte (en mémoire) ; c'est la TÂCHE qui décide de le garder (liste validée).
    expect(r.texte).toBe("TEXTE A NE JAMAIS STOCKER");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect((init.headers as Record<string, string>)["authorization"]).toBe("Bearer sk-secret");
    expect(String(init.body)).not.toContain("sk-secret");
  });

  it("usage absent ou HTTP en erreur : lève (réservation conservée), sans fuite de la clé", async () => {
    const sansUsage = moteurOpenai("sk-secret", (async () =>
      json({ output: reponse.output })) as never);
    await expect(sansUsage.interroger(Q)).rejects.toThrow(/usage/i);
    const erreur = moteurOpenai("sk-secret", (async () => json({ error: "x" }, 500)) as never);
    await expect(erreur.interroger(Q)).rejects.toThrow(/500/);
    await expect(erreur.interroger(Q)).rejects.not.toThrow(/sk-secret/);
  });
});

describe("adaptateur Perplexity (Sonar)", () => {
  it("garde la liste `citations`, pas le texte ; coût = jetons + frais de requête", async () => {
    const f = vi.fn(async () =>
      json({
        choices: [{ message: { content: "TEXTE A NE JAMAIS STOCKER" } }],
        citations: ["https://example.fr/a", "https://axion-ia.com/x"],
        search_results: [{ url: "https://non-cite.fr/" }],
        usage: { prompt_tokens: 500, completion_tokens: 300 },
      }),
    );
    const m = moteurPerplexity("pplx-secret", f as never);
    const r = await m.interroger(Q);
    expect(r.urls).toEqual(["https://example.fr/a", "https://axion-ia.com/x"]);
    expect(r.nbRecherches).toBe(1);
    expect(r.coutUsd).toBeLessThanOrEqual(m.coutMaxUsd());
    expect(r.texte).toBe("TEXTE A NE JAMAIS STOCKER");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.perplexity.ai/chat/completions");
    expect((init.headers as Record<string, string>)["authorization"]).toBe("Bearer pplx-secret");
  });
});

describe("adaptateur Gemini (ancrage Recherche Google)", () => {
  it("lit groundingChunks ; un lien de redirection est ramené au domaine du titre", async () => {
    const f = vi.fn(async () =>
      json({
        candidates: [
          {
            content: { parts: [{ text: "TEXTE A NE JAMAIS STOCKER" }] },
            groundingMetadata: {
              webSearchQueries: ["a"],
              groundingChunks: [
                { web: { uri: "https://example.fr/a", title: "Exemple" } },
                {
                  web: {
                    uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc",
                    title: "axion-ia.com",
                  },
                },
              ],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 250 },
      }),
    );
    const m = moteurGemini("g-secret", f as never);
    const r = await m.interroger(Q);
    expect(r.texte).toBe("TEXTE A NE JAMAIS STOCKER");
    expect(r.urls).toEqual(["https://example.fr/a", "https://axion-ia.com/"]);
    expect(r.nbRecherches).toBe(1);
    expect(r.coutUsd).toBeLessThanOrEqual(m.coutMaxUsd());
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("g-secret");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("g-secret");
    const corps = JSON.parse(String(init.body)) as {
      generationConfig: { thinkingConfig: { thinkingBudget: number } };
    };
    expect(corps.generationConfig.thinkingConfig.thinkingBudget).toBe(0);
  });

  it("compte les jetons de réflexion et d'outil d'ancrage, sans dépasser la réservation", async () => {
    const usage = (extra: Record<string, number>) =>
      vi.fn(async () =>
        json({
          candidates: [{ groundingMetadata: { webSearchQueries: ["a"], groundingChunks: [] } }],
          usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 250, ...extra },
        }),
      );
    const m = moteurGemini("g-secret", usage({}) as never);
    const base = await m.interroger(Q);
    const m2 = moteurGemini(
      "g-secret",
      usage({ thoughtsTokenCount: 500, toolUsePromptTokenCount: 3000 }) as never,
    );
    const r = await m2.interroger(Q);
    // 3000 jetons d'entrée (0,3 $/M) + 500 jetons de sortie (2,5 $/M)
    expect(r.coutUsd - base.coutUsd).toBeCloseTo((3000 * 0.3 + 500 * 2.5) / 1e6, 9);
    expect(r.tokens).toEqual({ input: 3400, output: 750 });
    expect(r.coutUsd).toBeLessThanOrEqual(m2.coutMaxUsd());
  });
});

describe("clé absente = moteur indisponible", () => {
  it("aucune variable : aucun moteur actif, trois indisponibles, aucun appel réseau", () => {
    const f = vi.fn();
    const { actifs, indisponibles } = moteursExternes({}, f as never);
    expect(actifs).toEqual([]);
    expect(indisponibles.sort()).toEqual(["gemini", "openai", "perplexity"]);
    expect(f).not.toHaveBeenCalled();
  });
  it("une clé vide ou blanche compte pour absente ; une clé présente allume son moteur seul", () => {
    const { actifs, indisponibles } = moteursExternes(
      { PANEL_GEO_OPENAI_API_KEY: "  ", PANEL_GEO_PERPLEXITY_API_KEY: "k" },
      vi.fn() as never,
    );
    expect(actifs.map((m) => m.id)).toEqual(["perplexity"]);
    expect(indisponibles.sort()).toEqual(["gemini", "openai"]);
  });
});

describe("intervalle de Wilson", () => {
  it("échantillon nul : « indisponible », jamais 0", () => {
    expect(tauxCitation(0, 0)).toBe("indisponible");
  });
  it("à 95 % comme l'écran l'annonce : valeurs de référence", () => {
    const t = tauxCitation(3, 10);
    if (t === "indisponible") throw new Error("attendu un taux");
    expect(t.bas).toBeCloseTo(0.1078, 4);
    expect(t.haut).toBeCloseTo(0.6032, 4);
    expect(tauxCitation(0, 90)).toMatchObject({ bas: 0, haut: expect.closeTo(0.0409, 4) });
  });
  it("taux, bornes cohérentes et n affiché", () => {
    const t = tauxCitation(3, 10);
    if (t === "indisponible") throw new Error("attendu un taux");
    expect(t.n).toBe(10);
    expect(t.taux).toBeCloseTo(0.3, 5);
    expect(t.bas).toBeLessThan(0.3);
    expect(t.haut).toBeGreaterThan(0.3);
    expect(t.bas).toBeGreaterThanOrEqual(0);
    expect(t.haut).toBeLessThanOrEqual(1);
  });
});

// ── Intégration dans la tâche ────────────────────────────────────────────────

const LUNDI = () => new Date("2026-11-30T08:17:00Z");
const VALIDEE = { version: "v1", validee: true, questions: LISTE_PROPOSEE.questions };

function prismaFactice(existantes: Array<{ questionId: string; moteur: string }> = []) {
  const create = vi.fn(async () => ({}));
  return {
    create,
    prisma: {
      contentGenConfig: {
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
          where.key === "geo_panel" ? { value: { actif: true } } : { value: VALIDEE },
        ),
      },
      geoPanelReponse: {
        findMany: vi.fn(async () => existantes),
        create,
      },
    } as never,
  };
}

const REPONSE_CLAUDE = {
  content: [{ type: "text", citations: [{ url: "https://www.axion-ia.com/fr" }] }],
  usage: { input_tokens: 10, output_tokens: 10, server_tool_use: { web_search_requests: 1 } },
};

function faux(id: string, urls: string[], comportement?: () => never): MoteurExterne {
  return {
    id,
    coutMaxUsd: () => 0.5,
    interroger: vi.fn(async () => {
      if (comportement) comportement();
      return { urls, nbRecherches: 1, coutUsd: 0.02, tokens: { input: 10, output: 10 } };
    }),
  };
}

function deps(over: Record<string, unknown> = {}) {
  return {
    appeler: vi.fn(async () => REPONSE_CLAUDE as never),
    reserver: vi.fn(async () => ({ model: "m", reservation: { id: "r" } }) as never),
    solder: vi.fn(async () => undefined as never),
    creerPorteur: vi.fn(async () => ({ jobId: "j1", contentType: "blog_article" })),
    maintenant: LUNDI,
    blogClaudeActif: () => true,
    ...over,
  };
}

describe("panel multi-moteurs", () => {
  it("par défaut (aucune clé) : Claude seul, comme avant, aucun appel réseau", async () => {
    const f = vi.spyOn(globalThis, "fetch");
    const { prisma, create } = prismaFactice();
    const r = await tachePanelGeo({ prisma, ...deps() });
    expect(r).toMatchObject({ issue: "fait", posees: 3, arret: null });
    expect(
      (create.mock.calls as unknown as Array<[{ data: { moteur: string } }]>).map(
        (c) => c[0].data.moteur,
      ),
    ).toEqual(["claude-web-search", "claude-web-search", "claude-web-search"]);
    expect(f).not.toHaveBeenCalled();
    f.mockRestore();
  });

  it("moteur externe : coût RÉSERVÉ avant l'appel (montant maximal), solde au coût réel, ligne par moteur", async () => {
    const ordre: string[] = [];
    const m = faux("openai", ["https://x.fr/", "https://axion-ia.com/a"]);
    (m.interroger as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      ordre.push("appel-openai");
      return {
        urls: ["https://x.fr/", "https://axion-ia.com/a"],
        nbRecherches: 1,
        coutUsd: 0.02,
        tokens: { input: 10, output: 10 },
      };
    });
    const reserver = vi.fn(async (_r: unknown, _role: unknown, _d: unknown, frais: unknown) => {
      ordre.push(`reserver:${String(frais)}`);
      return { model: "m", reservation: { id: "r" } } as never;
    });
    const { prisma, create } = prismaFactice();
    const d = deps({ moteurs: [m], reserver });
    await tachePanelGeo({ prisma, ...d });
    const i = ordre.indexOf("appel-openai");
    expect(ordre[i - 1]).toBe("reserver:0.5");
    expect(d.solder).toHaveBeenCalledWith("r", 0.02, { input: 10, output: 10 });
    const lignes = (create.mock.calls as unknown as Array<[{ data: Record<string, unknown> }]>)
      .map((c) => c[0].data)
      .filter((x) => x["moteur"] === "openai");
    expect(lignes).toHaveLength(3);
    expect(lignes[0]).toMatchObject({ presente: true, rang: 2, coutUsd: 0.02 });
  });

  it("un moteur en erreur n'arrête pas les autres ni Claude", async () => {
    const casse = faux("openai", [], () => {
      throw new Error("HTTP 500");
    });
    const bon = faux("perplexity", ["https://axion-ia.com/"]);
    const { prisma, create } = prismaFactice();
    const r = await tachePanelGeo({ prisma, ...deps({ moteurs: [casse, bon] }) });
    const moteurs = (create.mock.calls as unknown as Array<[{ data: { moteur: string } }]>).map(
      (c) => c[0].data.moteur,
    );
    expect(moteurs.filter((x) => x === "perplexity")).toHaveLength(3);
    expect(moteurs.filter((x) => x === "claude-web-search")).toHaveLength(3);
    expect(moteurs).not.toContain("openai");
    expect(casse.interroger).toHaveBeenCalledTimes(1); // le moteur fautif s'arrête, pas les autres
    expect(r).toMatchObject({ issue: "fait", arret: "appel_en_echec" });
  });

  it("refus de la porte de coût : toute la passe s'arrête, aucun autre appel", async () => {
    const m = faux("openai", []);
    const reserver = vi.fn(async () => {
      throw new BlogClaudeRefusError("plafond", "plafond_jour");
    });
    const { prisma, create } = prismaFactice();
    const d = deps({ moteurs: [m], reserver });
    const r = await tachePanelGeo({ prisma, ...d });
    expect(r).toMatchObject({ arret: "porte_de_cout:plafond_jour", posees: 0 });
    expect(m.interroger).not.toHaveBeenCalled();
    expect(d.appeler).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(reserver).toHaveBeenCalledTimes(1);
  });

  it("question déjà posée à un moteur : seulement ce moteur est sauté", async () => {
    const m = faux("openai", []);
    const du = questionsDuJour(LISTE_PROPOSEE.questions, "2026-11-30");
    const { prisma } = prismaFactice(du.map((q) => ({ questionId: q.id, moteur: "openai" })));
    await tachePanelGeo({ prisma, ...deps({ moteurs: [m] }) });
    expect(m.interroger).not.toHaveBeenCalled();
  });

  it("moteurs indisponibles (clé absente) signalés dans l'issue", async () => {
    const { prisma } = prismaFactice();
    const r = await tachePanelGeo({ prisma, ...deps({ moteursIndisponibles: ["gemini"] }) });
    expect(r).toMatchObject({ indisponibles: ["gemini"] });
  });
});
