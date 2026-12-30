/**
 * Lot L1 (conception § 6, tests 10 à 12) : appel réel au modèle des rôles de la chaîne.
 * Aucun réseau, aucune base : réservation, appel et solde sont injectés. Chiffres FICTIFS.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/press/pdf-extract", () => ({
  pdfBufferToText: vi.fn(async (b: Buffer) => `PDF:${b.toString("utf8")}`),
}));
import { BlogClaudeRefusError } from "../../providers/blog-claude";
import type { GenerationRequest } from "../../providers/IProvider";
import { FactCheckClaudeError, type ReponseMessages } from "../../clients/claude-search";
import { MODELES_ROLES, type RoleChaine } from "../roles/commun";
import {
  creerAppelModeleChaine,
  fraisFixesOutilsUsd,
  roleBlogDeChaine,
  type DependancesAppelChaine,
  erreursLectureDeLaReponse,
  sourcesDeLaReponse,
  sourcesDeLaReponseAvecPdf,
} from "./appel-modele-io";

const ENV_OK = { DATABASE_URL: "postgresql://u:p@db.interne:5432/axion" };

function reponse(extra: Partial<ReponseMessages> = {}): ReponseMessages {
  return {
    content: [{ type: "text", text: '{"ok":true}' }],
    stop_reason: "end_turn",
    usage: { input_tokens: 1000, output_tokens: 500 },
    ...extra,
  };
}

function montage(over: Partial<DependancesAppelChaine> = {}) {
  const reserver = vi.fn(async (_req: GenerationRequest) => ({
    model: "m",
    reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
  }));
  const solder = vi.fn(async () => undefined);
  const appeler = vi.fn(async (_corps: Record<string, unknown>) => reponse());
  const attendre = vi.fn(async (_ms: number) => undefined);
  const marquerDoute = vi.fn(async (_id: string, _role: string) => undefined);
  const appel = creerAppelModeleChaine("job1", "blog_article", {
    reserver: reserver as unknown as NonNullable<DependancesAppelChaine["reserver"]>,
    solder,
    appeler,
    env: ENV_OK,
    attendre,
    marquerDoute,
    ...over,
  });
  return { appel, reserver, solder, appeler, attendre, marquerDoute };
}

const REQ = { system: "système", user: "utilisateur", maxTokens: 2000 };
const avec = (role: RoleChaine, extra: Record<string, unknown> = {}) => ({
  ...REQ,
  role,
  modele: MODELES_ROLES[role],
  ...extra,
});

describe("L1 test 10 : réserver avant, solder au coût réel, écrire le rôle", () => {
  it("réserve (avec le rôle) AVANT l'appel, puis solde au coût réel", async () => {
    const ordre: string[] = [];
    const m = montage();
    m.reserver.mockImplementation(async () => {
      ordre.push("reserver");
      return { model: "m", reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 } };
    });
    m.appeler.mockImplementation(async () => {
      ordre.push("appeler");
      return reponse();
    });
    m.solder.mockImplementation(async () => {
      ordre.push("solder");
    });
    const r = await m.appel(avec("redacteur"));
    expect(ordre).toEqual(["reserver", "appeler", "solder"]);
    // Opus 5.5 : 1000 × 4 + 500 × 20 par million = 0,014 $.
    expect(r.coutUsd).toBeCloseTo(0.014, 6);
    expect(m.solder).toHaveBeenCalledWith("L1", expect.closeTo(0.014, 6), {
      input: 1000,
      output: 500,
    });
    expect(r.texte).toBe('{"ok":true}');
    // Le rôle de la chaîne est le dernier argument (écrit dans CostLedger.role) ; clé Opus.
    const args = m.reserver.mock.calls[0] as unknown as unknown[];
    expect(args[1]).toBe("chaine_opus");
    expect(args[4]).toBe("redacteur");
    expect((args[0] as GenerationRequest).jobId).toBe("job1");
    expect((args[0] as GenerationRequest).model).toBe("claude-opus-5-5");
  });

  it("rôle Sonnet : clé chaine_sonnet, tarif Sonnet", async () => {
    const m = montage();
    const r = await m.appel(avec("verificateur"));
    expect((m.reserver.mock.calls[0] as unknown as unknown[])[1]).toBe("chaine_sonnet");
    expect(r.coutUsd).toBeCloseTo(0.007, 6);
  });

  it("recherches facturées et jetons de cache comptés dans le coût réel", async () => {
    const m = montage();
    m.appeler.mockResolvedValue(
      reponse({
        usage: {
          input_tokens: 1000,
          output_tokens: 500,
          cache_read_input_tokens: 10_000,
          server_tool_use: { web_search_requests: 3 },
        },
      }),
    );
    const r = await m.appel(avec("collecteur", { outils: ["web_search"], maxRecherches: 3 }));
    // 1000×2 + 500×10 + 10000×0,1 = 8 000 /1e6 + 3 × 0,01
    expect(r.coutUsd).toBeCloseTo(0.008 + 0.03, 6);
  });

  it("frais fixes des outils : recherches × 0,01 $ + lectures × 8 000 jetons d'entrée", async () => {
    const f = fraisFixesOutilsUsd("claude-sonnet-5-5", {
      ...REQ,
      maxRecherches: 8,
      maxLectures: 10,
    });
    expect(f).toBeCloseTo(8 * 0.01 + (10 * 8000 * 2) / 1e6, 6);
    const m = montage();
    await m.appel(
      avec("collecteur", {
        outils: ["web_search", "web_fetch"],
        maxRecherches: 8,
        maxLectures: 10,
      }),
    );
    expect((m.reserver.mock.calls[0] as unknown as unknown[])[3]).toBeCloseTo(f, 6);
  });

  it("sans outil : aucun frais fixe, aucun champ `tools`", async () => {
    const m = montage();
    await m.appel(avec("expert"));
    expect((m.reserver.mock.calls[0] as unknown as unknown[])[3]).toBe(0);
    expect(m.appeler.mock.calls[0]![0]).not.toHaveProperty("tools");
  });

  it("outils demandés : web_search_20260318 et web_fetch_20260318 avec leurs bornes", async () => {
    const m = montage();
    await m.appel(
      avec("strateg", { outils: ["web_search", "web_fetch"], maxRecherches: 5, maxLectures: 5 }),
    );
    const corps = m.appeler.mock.calls[0]![0] as { tools: Array<Record<string, unknown>> };
    expect(corps.tools).toEqual([
      {
        type: "web_search_20260318",
        name: "web_search",
        max_uses: 5,
        allowed_callers: ["direct"],
      },
      {
        type: "web_fetch_20260318",
        name: "web_fetch",
        max_uses: 5,
        max_content_tokens: 8000,
        blocked_domains: ["anc.gouv.fr"],
        allowed_callers: ["direct"],
      },
    ]);
    expect(m.appeler.mock.calls[0]![0]).not.toHaveProperty("temperature");
  });

  it("sources : pages lues avec leur texte, résultats de recherche sans texte", async () => {
    const m = montage();
    m.appeler.mockResolvedValue(
      reponse({
        content: [
          { type: "text", text: "x" },
          {
            type: "web_search_tool_result",
            content: [{ url: "https://a.example/p", title: "A" }],
          },
          {
            type: "web_fetch_tool_result",
            content: {
              type: "web_fetch_result",
              url: "https://b.example/q",
              content: { title: "B", source: { data: "texte de la page" } },
            },
          },
        ],
      }),
    );
    const r = await m.appel(avec("collecteur", { outils: ["web_fetch"], maxLectures: 1 }));
    expect(r.sources).toEqual([
      { url: "https://a.example/p", titre: "A" },
      { url: "https://b.example/q", titre: "B", texte: "texte de la page" },
    ]);
  });

  it("réservation refusée : l'API n'est jamais appelée, rien n'est soldé", async () => {
    const m = montage();
    m.reserver.mockRejectedValue(new BlogClaudeRefusError("plafond", "plafond_jour"));
    await expect(m.appel(avec("redacteur"))).rejects.toMatchObject({ code: "plafond_jour" });
    expect(m.appeler).not.toHaveBeenCalled();
    expect(m.solder).not.toHaveBeenCalled();
  });

  it("erreur d'API : réservation conservée au maximum (aucun solde)", async () => {
    const m = montage();
    m.appeler.mockRejectedValue(new FactCheckClaudeError("HTTP 500", "appel", 500));
    await expect(m.appel(avec("redacteur"))).rejects.toThrow("HTTP 500");
    expect(m.solder).not.toHaveBeenCalled();
  });

  it("429 ou crédit épuisé : rien n'a été facturé, la réservation est soldée à zéro", async () => {
    for (const refus of [
      new FactCheckClaudeError("HTTP 429", "appel", 429),
      new FactCheckClaudeError("Your credit balance is too low", "appel", 400),
    ]) {
      const m = montage();
      m.appeler.mockRejectedValue(refus);
      await expect(m.appel(avec("redacteur"))).rejects.toBe(refus);
      expect(m.solder).toHaveBeenCalledWith("L1", 0, { input: 0, output: 0 });
    }
  });

  it("clé absente : rien n'est parti, la réservation est soldée à zéro", async () => {
    const m = montage();
    m.appeler.mockRejectedValue(new FactCheckClaudeError("Clé absente", "cle_absente"));
    await expect(m.appel(avec("redacteur"))).rejects.toThrow();
    expect(m.solder).toHaveBeenCalledWith("L1", 0, { input: 0, output: 0 });
  });

  it("usage absent : coût non établi, réservation maximale conservée", async () => {
    const m = montage();
    m.appeler.mockResolvedValue({ content: [{ type: "text", text: "x" }] });
    await expect(m.appel(avec("redacteur"))).rejects.toMatchObject({ detail: "usage_absent" });
    expect(m.solder).not.toHaveBeenCalled();
  });

  it("Opus n'est jamais une relecture : la clé du blog n'est ni `relecture` ni `court`", () => {
    for (const r of Object.keys(MODELES_ROLES) as RoleChaine[]) {
      expect(["chaine_opus", "chaine_sonnet"]).toContain(roleBlogDeChaine(r));
    }
    expect(roleBlogDeChaine("redacteur")).toBe("chaine_opus");
    expect(roleBlogDeChaine("editeur")).toBe("chaine_sonnet");
  });
});

describe("L1 test 11 : modèle imposé par le rôle", () => {
  it("un modèle différent de MODELES_ROLES[role] est refusé avant toute réservation", async () => {
    const m = montage();
    await expect(
      m.appel({ ...REQ, role: "redacteur", modele: "claude-sonnet-5-5" }),
    ).rejects.toMatchObject({ code: "modele_interdit" });
    await expect(
      m.appel({ ...REQ, role: "verificateur", modele: "claude-opus-5-5" }),
    ).rejects.toMatchObject({ code: "modele_interdit" });
    expect(m.reserver).not.toHaveBeenCalled();
    expect(m.appeler).not.toHaveBeenCalled();
  });

  it.each(["claude-haiku-5-5", "claude-haiku-4-5-20251001", "claude-fable-5", "gpt-5", ""])(
    "le modèle « %s » est refusé",
    async (modele) => {
      const m = montage();
      await expect(m.appel({ ...REQ, role: "editeur", modele })).rejects.toMatchObject({
        code: "modele_interdit",
      });
      expect(m.reserver).not.toHaveBeenCalled();
      expect(m.appeler).not.toHaveBeenCalled();
    },
  );

  it("un rôle inconnu est refusé", async () => {
    const m = montage();
    await expect(
      m.appel({ ...REQ, role: "inconnu" as RoleChaine, modele: "claude-opus-5-5" }),
    ).rejects.toMatchObject({ code: "modele_interdit" });
    expect(m.reserver).not.toHaveBeenCalled();
  });

  it("chaque rôle passe avec son propre modèle", async () => {
    for (const role of Object.keys(MODELES_ROLES) as RoleChaine[]) {
      const m = montage();
      await expect(m.appel(avec(role))).resolves.toBeDefined();
      expect(m.appeler.mock.calls[0]![0]).toMatchObject({ model: MODELES_ROLES[role] });
    }
  });
});

describe("L1 test 12 : sous stub.invalid, éteint sans requête", () => {
  it("lève « éteint » sans réserver, sans appeler, sans solder", async () => {
    const m = montage({ env: { DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub" } });
    const err = await m.appel(avec("strateg")).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BlogClaudeRefusError);
    expect((err as BlogClaudeRefusError).code).toBe("eteint");
    expect(m.reserver).not.toHaveBeenCalled();
    expect(m.appeler).not.toHaveBeenCalled();
    expect(m.solder).not.toHaveBeenCalled();
  });
});

describe("C27quater : erreurs de lecture web_fetch comptées", () => {
  it("rend les codes d'erreur des web_fetch_tool_result en échec, jamais en silence", () => {
    const reponse = {
      content: [
        {
          type: "web_fetch_tool_result",
          content: { type: "web_fetch_tool_error", error_code: "url_not_accessible" },
        },
        { type: "web_fetch_tool_result", content: { type: "web_fetch_tool_error" } },
        {
          type: "web_fetch_tool_result",
          content: { type: "web_fetch_result", url: "https://a.fr/1" },
        },
      ],
    } as unknown as Parameters<typeof erreursLectureDeLaReponse>[0];
    expect(erreursLectureDeLaReponse(reponse)).toEqual(["url_not_accessible", "inconnu"]);
  });
});

describe("C45 : documents web_fetch non texte", () => {
  const doc = (url: string, source: Record<string, unknown>) => ({
    type: "web_fetch_tool_result",
    content: { type: "web_fetch_result", url, content: { title: "T", source } },
  });
  const rep = (...blocs: unknown[]) => ({ content: blocs }) as unknown as ReponseMessages;
  const b64 = (t: string) => Buffer.from(t, "utf8").toString("base64");

  it("source « text » : texte tel quel ; base64 text/* : décodé", () => {
    const r = sourcesDeLaReponse(
      rep(
        doc("https://a.fr/1", { type: "text", media_type: "text/plain", data: "bonjour" }),
        doc("https://a.fr/2", { type: "base64", media_type: "text/plain", data: b64("décodé") }),
      ),
    );
    expect(r.map((x) => x.texte)).toEqual(["bonjour", "décodé"]);
  });

  it("PDF base64 : jamais pris pour du texte (sans texte en synchrone)", () => {
    const r = sourcesDeLaReponse(
      rep(
        doc("https://a.fr/p.pdf", {
          type: "base64",
          media_type: "application/pdf",
          data: b64("%PDF"),
        }),
      ),
    );
    expect(r).toEqual([{ url: "https://a.fr/p.pdf", titre: "T", texte: "" }]);
  });

  it("source ni « text » ni « base64 » : data jamais rangé dans texte", () => {
    const r = sourcesDeLaReponse(
      rep(doc("https://a.fr/x", { type: "url", media_type: "application/pdf", data: "AAAA" })),
    );
    expect(r).toEqual([{ url: "https://a.fr/x", titre: "T", texte: "" }]);
  });

  it("PDF base64 : texte extrait par sourcesDeLaReponseAvecPdf", async () => {
    const r = await sourcesDeLaReponseAvecPdf(
      rep(
        doc("https://a.fr/p.pdf", {
          type: "base64",
          media_type: "application/pdf",
          data: b64("loi"),
        }),
        doc("https://a.fr/1", { type: "text", media_type: "text/plain", data: "page" }),
      ),
    );
    expect(r.map((x) => x.texte)).toEqual(["PDF:loi", "page"]);
  });
});

describe("pannes du fournisseur : réessais courts et réservation douteuse", () => {
  const erreur = (status: number | undefined, apresMs?: number) => {
    const e = new FactCheckClaudeError(`HTTP ${status}`, "appel", status);
    if (apresMs !== undefined) e.reessayerApresMs = apresMs;
    return e;
  };

  it("429 puis réponse : un réessai, une seule réservation, soldée au coût réel", async () => {
    const m = montage();
    m.appeler.mockRejectedValueOnce(erreur(429, 12_000));
    const r = await m.appel(avec("expert"));
    expect(r.coutUsd).toBeGreaterThan(0);
    expect(m.attendre.mock.calls).toEqual([[12_000]]);
    expect(m.reserver).toHaveBeenCalledTimes(1);
    expect(m.solder).toHaveBeenCalledTimes(1);
    expect(m.solder).toHaveBeenCalledWith("L1", r.coutUsd, expect.anything());
  });

  it("529 sans outil qui dure : deux réessais, puis l'erreur ; réservation marquée douteuse", async () => {
    const m = montage();
    m.appeler.mockRejectedValue(erreur(529));
    await expect(m.appel(avec("expert"))).rejects.toThrow("HTTP 529");
    expect(m.appeler).toHaveBeenCalledTimes(3);
    expect(m.attendre.mock.calls).toEqual([[5_000], [20_000]]);
    expect(m.solder).not.toHaveBeenCalled();
    expect(m.marquerDoute).toHaveBeenCalledWith("L1", "expert");
  });

  it("retry-after au-delà de 90 s au total : aucun réessai plus tôt que demandé", async () => {
    const m = montage();
    m.appeler.mockRejectedValueOnce(erreur(429, 60_000)).mockRejectedValue(erreur(429, 40_000));
    await expect(m.appel(avec("expert"))).rejects.toThrow("HTTP 429");
    expect(m.appeler).toHaveBeenCalledTimes(2);
    expect(m.attendre.mock.calls).toEqual([[60_000]]);
    // 429 : rien facturé.
    expect(m.solder).toHaveBeenCalledWith("L1", 0, { input: 0, output: 0 });
    expect(m.marquerDoute).not.toHaveBeenCalled();
  });

  it.each([
    ["500", erreur(500), {}],
    ["coupure", new TypeError("fetch failed"), {}],
    [
      "529 avec outils (recherches possiblement facturées)",
      erreur(529),
      { outils: ["web_search"] },
    ],
  ])("jamais de réessai : %s", async (_nom, panne, extra) => {
    const m = montage();
    m.appeler.mockRejectedValue(panne);
    await expect(m.appel(avec("collecteur", extra))).rejects.toThrow();
    expect(m.appeler).toHaveBeenCalledTimes(1);
    expect(m.solder).not.toHaveBeenCalled();
    expect(m.marquerDoute).toHaveBeenCalledWith("L1", "collecteur");
  });

  it("réponse sans usage (payée) : jamais marquée douteuse", async () => {
    const m = montage();
    const { usage: _absent, ...sansUsage } = reponse();
    m.appeler.mockResolvedValue(sansUsage);
    await expect(m.appel(avec("expert"))).rejects.toThrow("Usage absent");
    expect(m.marquerDoute).not.toHaveBeenCalled();
    expect(m.solder).not.toHaveBeenCalled();
  });
});

describe("deux appels d'un rôle à outils : le premier, payé, reste compté", () => {
  it("2e appel refusé en 429 : le bloc est soldé au coût réel du 1er, jamais à zéro", async () => {
    const m = montage();
    m.appeler
      .mockResolvedValueOnce(
        reponse({ content: [{ type: "text", text: "Voici : {pas encore du JSON" }] }),
      )
      .mockRejectedValue(new FactCheckClaudeError("HTTP 429", "appel", 429));
    await expect(
      m.appel(
        avec("collecteur", {
          outils: ["web_search"],
          maxRecherches: 3,
          schemaJson: { type: "object", properties: { ok: { type: "boolean" } } },
        }),
      ),
    ).rejects.toThrow("HTTP 429");
    expect(m.solder).toHaveBeenCalledTimes(1);
    const [, cout] = m.solder.mock.calls[0] as unknown as [string, number];
    expect(cout).toBeGreaterThan(0);
  });
});
