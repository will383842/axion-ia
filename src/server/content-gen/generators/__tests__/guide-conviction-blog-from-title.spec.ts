/**
 * blog-from-title : fiche de secteur et contenus récents dans le prompt du PLAN, derrière
 * `CONTENU_GUIDE_CONVICTION_V1`. Éteint : prompt et hash identiques à l'actuel. Le bloc d'ancrage
 * de ville (bloc 2) n'apparaît jamais ici.
 */
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { blogFromTitleGenerator } from "../blog-from-title";
import { getPublic, serialiserFichePublic } from "../../kb/publics";
import type { GeneratorBaseInput } from "../types";

const BASE = {
  jobId: "job-test",
  contentType: "blog_from_title",
  targetSearchIntent: "informational",
  targetAudienceSize: "PME",
  primaryKeyword: "automatisation comptable",
} as unknown as GeneratorBaseInput;

const AVEC = {
  ...BASE,
  targetSecteur: "comptabilite_finance",
  targetPublic: "dirigeant-pme",
  anchorVilleSlug: "lyon",
  contenusRecentsSecteur: [{ titre: "Relancer les pièces manquantes", tache: "Relances" }],
} as unknown as GeneratorBaseInput;

async function promptsPlan(input: GeneratorBaseInput): Promise<string[]> {
  routerGenerate.mockReset();
  routerGenerate.mockResolvedValue({ output: "{}", costUsd: 0, tokensInput: 1, tokensOutput: 1 });
  await blogFromTitleGenerator.generate(input).catch(() => undefined);
  return routerGenerate.mock.calls
    .map(([req]) => String(req.userPrompt))
    .filter((p) => p.startsWith("Prépare le PLAN"));
}
const hash = (ps: string[]) => createHash("sha256").update(ps.join("\u0000")).digest("hex");

const sauve = process.env.CONTENU_GUIDE_CONVICTION_V1;
beforeEach(() => delete process.env.CONTENU_GUIDE_CONVICTION_V1);
afterEach(() => {
  if (sauve === undefined) delete process.env.CONTENU_GUIDE_CONVICTION_V1;
  else process.env.CONTENU_GUIDE_CONVICTION_V1 = sauve;
});

describe("blog-from-title × guide de conviction", () => {
  it("éteint : prompt et hash identiques, avec ou sans les nouvelles entrées", async () => {
    const sans = await promptsPlan(BASE);
    const avec = await promptsPlan(AVEC);
    expect(sans.length).toBeGreaterThan(0);
    expect(avec).toEqual(sans);
    expect(hash(avec)).toBe(hash(sans));
    for (const p of avec) expect(p).not.toContain("CONTENUS DÉJÀ ÉCRITS");
  });

  it("allumé : fiches de public et de secteur, liste des contenus, pas d'ancrage de ville", async () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    const fiche = getPublic("dirigeant-pme");
    expect(fiche).toBeDefined();
    const libellePublic = fiche!.libelle;
    expect(serialiserFichePublic(fiche!)).toContain(`=== PUBLIC VISÉ : ${libellePublic} ===`);
    const sans = await promptsPlan(BASE);
    const avec = await promptsPlan(AVEC);
    expect(avec.length).toBeGreaterThan(0);
    for (const p of avec) {
      expect(p).toContain("=== SECTEUR VISÉ");
      expect(p).toContain("=== CONTENUS DÉJÀ ÉCRITS POUR CE SECTEUR ===");
      expect(p).toContain("- Relancer les pièces manquantes (tâche : Relances)");
      expect(p).toContain(`=== PUBLIC VISÉ : ${libellePublic} ===`);
      expect(p).not.toMatch(/=== ANCRAGE/);
    }
    expect(hash(avec)).not.toBe(hash(sans));
  });
});
