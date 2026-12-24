/**
 * Tests : branchement de « faits avant publication » sur le worker (prisma et journal simulés).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";

const { majJob, majFiche, extraitDe, attendreExtraits } = vi.hoisted(() => ({
  majJob: vi.fn(),
  majFiche: vi.fn(),
  extraitDe: vi.fn(),
  attendreExtraits: vi.fn(),
}));
vi.mock("@/server/content-gen/links/extraits-sources", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  extraitDe,
  attendreExtraits,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenJob: { update: majJob }, reviewQueue: { update: majFiche } },
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(),
  logStepError: vi.fn(),
}));

import { appliquerFaitsAvantPublication } from "../faits-avant-publication-io";

const mots = (n: number): string => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");

const appeler = (output: Record<string, unknown>) =>
  appliquerFaitsAvantPublication({
    cgJobId: "job1",
    reviewQueueId: "rq1",
    contentType: "blog_from_rss",
    output,
    inputPayload: {},
    reviewNotes: null,
  });

describe("appliquerFaitsAvantPublication", () => {
  beforeEach(() => vi.clearAllMocks());

  it("resynchronise bodyText : la phrase retirée ne reste pas en ligne par la version texte", async () => {
    const bodyHtml = `<p>${mots(300)}. Le marché a crû de 42 % en 2024. ${mots(50)}.</p>`;
    const output: Record<string, unknown> = {
      bodyHtml,
      bodyText: bodyHtml
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    };
    expect(await appeler(output)).toBe(false);
    expect(output["bodyHtml"]).not.toContain("42 %");
    expect(output["bodyText"]).not.toContain("42 %");
    expect(output["bodyText"]).toContain("mot299");
    expect(majJob).not.toHaveBeenCalled();
  });

  it("ne crée pas de bodyText absent", async () => {
    const output: Record<string, unknown> = {
      bodyHtml: `<p>${mots(300)}. Hausse de 42 %. ${mots(50)}.</p>`,
    };
    expect(await appeler(output)).toBe(false);
    expect("bodyText" in output).toBe(false);
  });

  it("retient : fiche en attente avec le motif, job en relecture", async () => {
    const output = { bodyHtml: `<p>${mots(100)} <a href="https://faux.example/x">x</a>.</p>` };
    expect(await appeler(output)).toBe(true);
    expect(majJob).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "needs_review" }),
      }),
    );
    expect(majFiche).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "pending" }) }),
    );
  });
});

describe("appliquerFaitsAvantPublication : chiffre absent de l'extrait (AUD-L5b-1)", () => {
  const url = ALL_EXTERNAL_LINKS[0]?.url ?? "";
  const sortie = () => ({
    bodyHtml: `<p>${mots(100)}. Selon <a href="${url}">la source</a>, 42 % des PME en 2024.</p>`,
  });
  const regler = (chiffre: string, sources: string): void => {
    vi.stubEnv("CONTENU_CHIFFRE_DANS_EXTRAIT", chiffre);
    vi.stubEnv("CONTENU_SOURCES_AVEC_EXTRAIT", sources);
  };

  beforeEach(() => vi.resetAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["", "true"],
    ["true", ""],
    ["", ""],
  ])("réglages « %s » / « %s » : publié, aucune lecture d'extrait", async (chiffre, sources) => {
    regler(chiffre, sources);
    extraitDe.mockReturnValue("Rien ici.");
    expect(await appeler(sortie())).toBe(false);
    expect(extraitDe).not.toHaveBeenCalled();
    expect(attendreExtraits).not.toHaveBeenCalled();
    expect(majJob).not.toHaveBeenCalled();
  });

  it("allumé, chiffre absent : retenu avec la phrase et le chiffre", async () => {
    regler("true", "true");
    extraitDe.mockReturnValue("Rien ici.");
    expect(await appeler(sortie())).toBe(true);
    expect(attendreExtraits).toHaveBeenCalled();
    expect(majJob).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "needs_review" }) }),
    );
    const fiche = majFiche.mock.calls[0]?.[0] as { data: { status: string; reviewNotes: string } };
    expect(fiche.data.status).toBe("pending");
    expect(fiche.data.reviewNotes).toContain("42%");
    expect(fiche.data.reviewNotes).toContain("des PME");
  });

  it("allumé, cache d'extraits vide : publié", async () => {
    regler("true", "true");
    extraitDe.mockReturnValue(null);
    expect(await appeler(sortie())).toBe(false);
    expect(majJob).not.toHaveBeenCalled();
  });

  it("allumé, contrôle en erreur : publié", async () => {
    regler("true", "true");
    attendreExtraits.mockRejectedValue(new Error("panne"));
    expect(await appeler(sortie())).toBe(false);
    expect(majJob).not.toHaveBeenCalled();
  });
});
