/**
 * Tests : branchement de « faits avant publication » sur le worker (prisma et journal simulés).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const { majJob, majFiche } = vi.hoisted(() => ({ majJob: vi.fn(), majFiche: vi.fn() }));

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
