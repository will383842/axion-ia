/**
 * GEO-H : un article ne doublonne pas une page de cas concrets.
 * 1. l'index suit sa source (catalogue et contenus enrichis) ; 2. la garde signale un sujet quasi identique à un cas ;
 * 3. un sujet différent passe ; 4. les deux corpus réels (plan 365 et campagnes) contiennent les pages de cas.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { vide } = vi.hoisted(() => ({ vide: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: vide },
    articleTranslation: { findMany: vide },
    fAQ: { findMany: vide },
  },
}));

import {
  __reinitialiserCorpusCampagne,
  chargerCorpusCampagne,
  doublonDeCampagne,
} from "../../lib/garde-doublon-campagne";
import {
  chercherDoublonSujet,
  chercherVoisinHorsBlog,
  lireAutresPages,
} from "../../plan-365/controle-doublon-io";
import { TITRES_2027_PRIORITE } from "../../plan-365/titres-2027-donnees";
import { detecterDoublonSujet, pageCiteeDe } from "../garde-doublon-sujet";
import {
  construireIndexCasConcrets,
  pagesCasConcrets,
  type CasSource,
  type EnrichiSource,
} from "../pages-cas-concrets";
import { INDEX_CAS_CONCRETS } from "../pages-cas-concrets.generated";

const DOSSIER = join(__dirname, "../../../../content/cas-concrets");
const json = <T>(f: string): T => JSON.parse(readFileSync(join(DOSSIER, f), "utf8")) as T;
const catalogue = json<CasSource[]>("catalogue-cas-concrets.json");
const enrichis = readdirSync(join(DOSSIER, "enrichis"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => json<EnrichiSource>(`enrichis/${f}`));

const TITRE_CAS = "Gagnez les visiteurs du soir avec un assistant sur votre site";
const QUESTION_CAS = "Comment relancer une facture échue avec l'IA ?";
const job = { jobId: "j1", jobCreeLe: new Date("2026-12-22T10:00:00Z") };

beforeEach(() => {
  vide.mockReset().mockResolvedValue([]);
  __reinitialiserCorpusCampagne();
});

describe("index des pages de cas concrets", () => {
  it("suit le catalogue et les contenus enrichis (sinon : pnpm tsx scripts/content-gen/generer-index-cas-concrets.ts)", () => {
    expect(INDEX_CAS_CONCRETS).toEqual(construireIndexCasConcrets(catalogue, enrichis));
  });

  it("une page par cas ; le titre du cas et la question principale y sont", () => {
    expect(INDEX_CAS_CONCRETS).toHaveLength(catalogue.length);
    const titres = pagesCasConcrets().map((p) => p.titre);
    expect(titres).toContain(TITRE_CAS);
    expect(titres).toContain(QUESTION_CAS);
  });

  it("le slug n'est jamais lu par la détection, seulement affiché", () => {
    for (const p of pagesCasConcrets()) {
      expect(p.slug).toBe("");
      expect(p.slugReel).toMatch(/^[a-z0-9-]+$/);
    }
  });
});

describe("garde de doublon contre les pages de cas", () => {
  const corpus = pagesCasConcrets().map((p) => ({ ...p, source: "publie" as const }));

  it("sujet quasi identique au titre d'un cas : doublon, page nommée", () => {
    const d = detecterDoublonSujet(
      { titre: "Gagner les visiteurs du soir avec un assistant sur son site" },
      corpus,
    );
    expect(d?.avec.genre).toBe("cas_concret");
    expect(d?.detail).toContain("page de cas concrets");
    expect(d?.detail).toContain("assistant-qui-repond-sur-votre-site");
  });

  it("sujet quasi identique à la question principale d'un cas : doublon", () => {
    const d = detecterDoublonSujet(
      { titre: "Comment relancer une facture échue avec une IA ?" },
      corpus,
    );
    expect(d?.avec.genre).toBe("cas_concret");
  });

  it("sujet différent : passe, même si son mot-clé est contenu dans l'adresse d'un cas", () => {
    expect(
      detecterDoublonSujet(
        {
          titre: "Faire son rapprochement bancaire plus vite, sans pièce manquante",
          motCle: "rapprochement bancaire",
        },
        corpus,
      ),
    ).toBeNull();
    expect(
      detecterDoublonSujet({ titre: "Quel budget prévoir pour un premier projet d'IA ?" }, corpus),
    ).toBeNull();
  });

  it("aucun titre de la liste 2027 n'est écarté par une page de cas", () => {
    const ecartes = TITRES_2027_PRIORITE.filter((s) =>
      detecterDoublonSujet({ titre: s.question, motCle: s.motCle }, corpus),
    ).map((s) => s.question);
    expect(ecartes).toEqual([]);
  });

  it("une page de cas n'est pas une page citée (ni article ni FAQ à relire en base)", () => {
    const d = detecterDoublonSujet({ titre: TITRE_CAS }, corpus)!;
    expect(pageCiteeDe(d)).toBeNull();
  });
});

describe("branchement dans les corpus réels", () => {
  it("plan 365 et dépôt : lireAutresPages contient les pages de cas", async () => {
    const pages = await lireAutresPages();
    expect(pages.filter((p) => p.genre === "cas_concret")).toEqual(pagesCasConcrets());
  });

  it("avant rédaction : un sujet quasi identique à un cas est refusé, un autre passe", async () => {
    expect((await chercherDoublonSujet({ titre: TITRE_CAS, ...job }))?.avec.genre).toBe(
      "cas_concret",
    );
    expect(
      await chercherDoublonSujet({ titre: "Choisir son premier projet d'IA en PME", ...job }),
    ).toBeNull();
  });

  it("à la publication : signalé seulement, l'article déjà écrit n'est pas annulé", async () => {
    expect(
      await chercherDoublonSujet({ titre: TITRE_CAS, ...job, horsBlog: "signaler" }),
    ).toBeNull();
    expect((await chercherVoisinHorsBlog({ titre: TITRE_CAS }))?.avec.genre).toBe("cas_concret");
  });

  it("campagnes : un sujet quasi identique à un cas est sauté, même si la base est illisible", async () => {
    expect(doublonDeCampagne(TITRE_CAS, await chargerCorpusCampagne())?.avec.genre).toBe(
      "cas_concret",
    );
    __reinitialiserCorpusCampagne();
    vide.mockRejectedValue(new Error("base muette"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const corpus = await chargerCorpusCampagne();
    warn.mockRestore();
    expect(doublonDeCampagne(TITRE_CAS, corpus)?.avec.genre).toBe("cas_concret");
    expect(doublonDeCampagne("audit IA pour TPE", corpus)).toBeNull();
  });
});
