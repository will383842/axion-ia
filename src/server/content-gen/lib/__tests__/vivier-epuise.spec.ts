// @vitest-environment node
/**
 * F117 — vivier de mots-clés épuisé : arrêt AVANT tout appel IA payant, sans confondre
 * avec une panne de base (qui doit suivre la reprise BullMQ normale).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { MESSAGE_VIVIER_EPUISE, evaluerVivierEpuise } from "@/server/content-gen/lib/vivier-epuise";

const sondeOk = () => vi.fn(async () => 1);

describe("evaluerVivierEpuise", () => {
  it("vivier vide (sélecteur null, blog_article sans sujet) : arrêt, base sondée", async () => {
    const sonde = sondeOk();
    const r = await evaluerVivierEpuise({
      contentType: "blog_article",
      inputPayload: {},
      motCleSelectionne: null,
      sondeBase: sonde,
    });
    expect(r).toBe("arreter");
    expect(sonde).toHaveBeenCalledTimes(1);
  });

  it("mot-clé rendu par le sélecteur : on continue", async () => {
    const r = await evaluerVivierEpuise({
      contentType: "blog_article",
      inputPayload: {},
      motCleSelectionne: "formation ia",
      sondeBase: sondeOk(),
    });
    expect(r).toBe("continuer");
  });

  it.each([
    ["blog_from_title", {}],
    ["blog_from_keywords", {}],
    ["blog_from_rss", {}],
    ["barometer_insight", {}],
    ["guide_pilier", {}],
    ["landing_ville", {}],
    ["blog_article", { title: "Un titre" }],
    ["blog_article", { topic: "Un sujet" }],
    ["blog_article", { refreshArticleId: "a1" }],
    ["blog_article", { rssTitle: "Actu" }],
    ["blog_article", { primaryKeyword: "mot" }],
  ])("sujet fourni ou type hors sélecteur (%s %j) : on continue sans sonder", async (t, p) => {
    const sonde = sondeOk();
    const r = await evaluerVivierEpuise({
      contentType: t,
      inputPayload: p as Record<string, unknown>,
      motCleSelectionne: null,
      sondeBase: sonde,
    });
    expect(r).toBe("continuer");
    expect(sonde).not.toHaveBeenCalled();
  });

  it("régénération qualité (retour du juge) : on continue", async () => {
    const r = await evaluerVivierEpuise({
      contentType: "blog_article",
      inputPayload: {},
      motCleSelectionne: null,
      regenerationQualite: true,
      sondeBase: sondeOk(),
    });
    expect(r).toBe("continuer");
  });

  it("erreur de base : l'erreur remonte (reprise BullMQ), jamais « vivier épuisé »", async () => {
    await expect(
      evaluerVivierEpuise({
        contentType: "blog_article",
        inputPayload: {},
        motCleSelectionne: null,
        sondeBase: async () => {
          throw new Error("base indisponible");
        },
      }),
    ).rejects.toThrow("base indisponible");
  });
});

describe("câblage dans content-gen-worker.ts", () => {
  const src = readFileSync(
    join(process.cwd(), "src/server/queue/workers/content-gen-worker.ts"),
    "utf8",
  );
  it("l'arrêt écrit cancelled avec le message clair, avant la génération payante", () => {
    const iArret = src.indexOf("evaluerVivierEpuise(");
    const iAnnul = src.indexOf("MESSAGE_VIVIER_EPUISE", iArret);
    const iGen = src.indexOf("generator.generate({");
    expect(iArret).toBeGreaterThan(0);
    expect(iAnnul).toBeGreaterThan(iArret);
    expect(iGen).toBeGreaterThan(iAnnul);
    const bloc = src.slice(iArret, iArret + 2500);
    expect(bloc).toContain('status: "cancelled"');
    expect(bloc).toContain("completedAt");
    expect(bloc).toContain("rendreFicheSansEchec");
    expect(MESSAGE_VIVIER_EPUISE).toBe(
      "Plus de mot-clé disponible : aucun article lancé, aucune dépense. Ajoutez des mots-clés ou choisissez un sujet.",
    );
  });
});

import {
  filtreVivierVideAujourdhui,
  sansTypeBloque,
  typeBloqueParVivierVide,
  MESSAGE_VIVIER_EPUISE as MSG_F120,
} from "../vivier-epuise";

describe("F120 — fonctions pures du vivier vide côté orchestrateur", () => {
  it("retire blog_article seulement quand le vivier est vide", () => {
    const poids = { blog_article: 70, guide_pilier: 30 };
    expect(sansTypeBloque(poids, true)).toEqual({ guide_pilier: 30 });
    expect(sansTypeBloque(poids, false)).toEqual(poids);
    expect(poids).toEqual({ blog_article: 70, guide_pilier: 30 });
  });
  it("ne bloque que blog_article", () => {
    expect(typeBloqueParVivierVide("blog_article", true)).toBe(true);
    expect(typeBloqueParVivierVide("blog_article", false)).toBe(false);
    expect(typeBloqueParVivierVide("guide_pilier", true)).toBe(false);
  });
  it("le filtre vise la campagne, le message exact et le jour", () => {
    const d = new Date("2026-12-19T00:00:00Z");
    expect(filtreVivierVideAujourdhui("c1", d)).toEqual({
      campaignId: "c1",
      contentType: "blog_article",
      status: "cancelled",
      errorMessage: MSG_F120,
      createdAt: { gte: d },
    });
  });
});
